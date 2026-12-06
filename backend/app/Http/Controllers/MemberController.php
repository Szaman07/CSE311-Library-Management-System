<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Services\LibraryCards;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MemberController extends Controller
{
    /**
     * GET /api/accounts: members, for librarians.
     * Filters: ?status=pending, ?role=student, ?q=rahim (name, email or student ID;
     * the first digits of an ID are enough, e.g. ?q=2211042).
     */
    public function index(Request $request): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can see members.');
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:pending,active,suspended,deactivated'],
            'role' => ['sometimes', 'string', 'in:student,librarian'],
            'q' => ['sometimes', 'string', 'max:150'],
        ]);
        $members = Account::query()->select('account_id', 'name', 'email', 'role', 'status',
            'student_no', 'phone', 'last_login_at');
        if (isset($filters['status'])) {
            $members->where('status', $filters['status']);
        }
        if (isset($filters['role'])) {
            $members->where('role', $filters['role']);
        }
        if (isset($filters['q'])) {
            $q = $filters['q'];
            $members->where(function ($query) use ($q) {
                $query->where('name', 'like', '%'.$q.'%')
                    ->orWhere('email', 'like', '%'.$q.'%')
                    ->orWhere('student_no', 'like', $q.'%');
            });
        }

        return response()->json($members->orderBy('name')->orderBy('account_id')->get());
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can change members.');
        $data = $request->validate([
            'status' => ['required', 'string', 'in:active,suspended,deactivated'],
        ]);
        $status = $data['status'];
        $librarianId = (int) $request->user()->account_id;
        $members = DB::connection('lib_members');
        $account = $members->transaction(function () use ($members, $id, $status, $librarianId) {
            // Checkout locks this same account before lending, so deactivation cannot race an issue.
            $account = Account::query()->lockForUpdate()->find($id);
            if (! $account) {
                abort(404, 'Member not found.');
            }
            if ($account->role !== 'student') {
                abort(409, 'Librarian accounts cannot be changed here.');
            }
            if ($status === 'deactivated') {
                $openLoans = $members->selectOne(
                    'SELECT COUNT(*) AS n FROM lib_catalog.loan WHERE account_id = ? AND returned_at IS NULL',
                    [$id]
                )->n;
                if ($openLoans > 0) {
                    abort(409, 'This member still has books out.');
                }
                $unpaidFines = $members->selectOne(
                    'SELECT COUNT(*) AS n FROM lib_catalog.loan_fine_status WHERE account_id = ? AND is_paid = 0',
                    [$id]
                )->n;
                if ($unpaidFines > 0) {
                    abort(409, 'This member has unpaid fines.');
                }
            }

            $account->status = $status;
            $account->save();
            if ($status !== 'active') {
                $account->tokens()->delete();
            }
            // Closing an account (graduated or left) also clears any open holds and pending card requests.
            if ($status === 'deactivated') {
                $members->update(
                    "UPDATE lib_catalog.hold SET status = 'cancelled'
                     WHERE account_id = ? AND status IN ('waiting', 'ready')",
                    [$id]
                );
                $members->update(
                    "UPDATE card_request
                     SET status = 'rejected', handled_by = ?, handled_at = NOW(), librarian_note = 'Account closed.'
                     WHERE account_id = ? AND status = 'pending'",
                    [$librarianId, $id]
                );
            }

            return $account->only(['account_id', 'name', 'email', 'role', 'status', 'student_no']);
        }, 3);

        return response()->json($account);
    }

    /**
     * GET /api/accounts/{id}: one member, with cards, open loans and unpaid fines.
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can see members.');

        $members = DB::connection('lib_members');
        $account = $members->selectOne(
            'SELECT account_id, name, email, role, status, student_no, phone,
                    created_at, last_login_at
             FROM account WHERE account_id = ?',
            [$id]
        );
        if (! $account) {
            abort(404, 'Member not found.');
        }

        $account->cards = $members->select(
            'SELECT card_no, issued_on, expires_on, status
             FROM library_card WHERE account_id = ? ORDER BY issued_on',
            [$id]
        );

        $catalog = DB::connection('lib_catalog');
        $account->open_loans = $catalog->select(
            'SELECT l.loan_id, b.title, c.barcode, l.due_date
             FROM loan AS l
             JOIN book_copy AS c ON c.copy_id = l.copy_id
             JOIN book AS b ON b.book_id = c.book_id
             WHERE l.account_id = ? AND l.returned_at IS NULL
             ORDER BY l.due_date',
            [$id]
        );
        $account->unpaid_fines = $catalog->select(
            'SELECT loan_id, days_overdue, fine_amount, blocks_borrowing
             FROM loan_fine_status WHERE account_id = ? AND is_paid = 0',
            [$id]
        );

        return response()->json($account);
    }

    /**
     * POST /api/accounts/{id}/cards: issue a new card (the old one becomes 'replaced').
     * Students ask for one with a card request (CardRequestController).
     */
    public function issueCard(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can issue cards.');

        return response()->json(LibraryCards::issue($id), 201);
    }
}
