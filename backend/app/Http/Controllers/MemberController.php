<?php

namespace App\Http\Controllers;

use App\Models\Account;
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
        abort_unless($request->user()->role === 'librarian', 403, 'Only librarians can see members.');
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
        abort_unless($request->user()->role === 'librarian', 403, 'Only librarians can change members.');
        $data = $request->validate([
            'status' => ['required', 'string', 'in:active,suspended,deactivated'],
        ]);
        $status = $data['status'];
        $members = DB::connection('lib_members');
        $account = $members->transaction(function () use ($members, $id, $status) {
            // Checkout locks this same account before lending, so deactivation cannot race an issue.
            $account = Account::query()->lockForUpdate()->find($id);
            abort_unless($account, 404, 'Member not found.');
            abort_unless($account->role === 'student', 409, 'Librarian accounts cannot be changed here.');
            if ($status === 'deactivated') {
                $hasOpenLoan = $members->table('lib_catalog.loan')->where('account_id', $id)
                    ->whereNull('returned_at')->exists();
                abort_if($hasOpenLoan, 409, 'This member still has books out.');
                $hasUnpaidFine = $members->table('lib_catalog.loan_fine_status')->where('account_id', $id)
                    ->where('is_paid', 0)->exists();
                abort_if($hasUnpaidFine, 409, 'This member has unpaid fines.');
            }

            $account->status = $status;
            $account->save();
            if ($status !== 'active') {
                $account->tokens()->delete();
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
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can see members.');
        }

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
            'SELECT l.loan_id, b.title, l.due_date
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
     * POST /api/accounts/{id}/cards: issue a new card (also used to replace a lost one).
     */
    public function issueCard(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can issue cards.');
        }

        $db = DB::connection('lib_members');

        $card = $db->transaction(function () use ($db, $id) {
            $account = $db->selectOne(
                'SELECT account_id, role, status FROM account WHERE account_id = ? FOR UPDATE',
                [$id]
            );
            if (! $account) {
                abort(404, 'Member not found.');
            }
            if ($account->role !== 'student') {
                abort(409, 'Only students get library cards.');
            }
            if ($account->status !== 'active') {
                abort(409, 'Only active members can get a card.');
            }

            // Card numbers look like LIB-0002-2: the member's number, then which card it is.
            $cardsSoFar = $db->selectOne(
                'SELECT COUNT(*) AS n FROM library_card WHERE account_id = ?',
                [$id]
            )->n;
            $cardNo = 'LIB-'.str_pad((string) $id, 4, '0', STR_PAD_LEFT).'-'.($cardsSoFar + 1);

            // The old card must stop being active first: only one active card is allowed.
            $db->update(
                "UPDATE library_card SET status = 'replaced'
                 WHERE account_id = ? AND status = 'active'",
                [$id]
            );
            $db->insert(
                'INSERT INTO library_card (card_no, account_id, issued_on, expires_on)
                 VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 1 YEAR)',
                [$cardNo, $id]
            );

            return $db->selectOne(
                'SELECT card_no, account_id, issued_on, expires_on, status
                 FROM library_card WHERE card_no = ?',
                [$cardNo]
            );
        });

        return response()->json($card, 201);
    }

    /**
     * PATCH /api/me/card: a student reports their card lost.
     * Sends: { "status": "lost" }
     */
    public function reportLost(Request $request): JsonResponse
    {
        $request->validate([
            'status' => ['required', 'in:lost'],
        ]);

        $db = DB::connection('lib_members');
        $card = $db->selectOne(
            "SELECT card_id FROM library_card WHERE account_id = ? AND status = 'active'",
            [$request->user()->account_id]
        );
        if (! $card) {
            abort(404, 'You have no active card.');
        }

        $db->update(
            "UPDATE library_card SET status = 'lost' WHERE card_id = ?",
            [$card->card_id]
        );

        return response()->json($db->selectOne(
            'SELECT card_no, issued_on, expires_on, status FROM library_card WHERE card_id = ?',
            [$card->card_id]
        ));
    }

    /**
     * GET /api/cards?status=lost: lost cards whose owner has not been given a new one yet.
     */
    public function lostCards(Request $request): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can see lost cards.');
        }

        return response()->json(DB::connection('lib_members')->select(
            "SELECT c.card_no, a.account_id, a.name
             FROM library_card AS c
             JOIN account AS a ON a.account_id = c.account_id
             WHERE c.status = 'lost'
               AND NOT EXISTS (SELECT 1 FROM library_card AS n
                               WHERE n.account_id = c.account_id AND n.status = 'active')"
        ));
    }
}
