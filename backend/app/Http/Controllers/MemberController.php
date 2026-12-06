<?php

namespace App\Http\Controllers;

use App\Services\LibraryCards;
use App\Services\Notifications;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MemberController extends Controller
{
    /**
     * GET /api/accounts: list or search members (librarians only).
     * Filters: ?status=pending|active|suspended|deactivated, ?role=student|librarian,
     *          ?q=rahim (name, email, or the first digits of a student ID like 2211042).
     */
    public function index(Request $request): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can see members.');

        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:pending,active,suspended,deactivated'],
            'role' => ['sometimes', 'string', 'in:student,librarian'],
            'q' => ['sometimes', 'string', 'max:150'],
        ]);

        $sql = 'SELECT account_id, name, email, role, status, student_no, phone, last_login_at
                FROM account
                WHERE 1 = 1';
        $params = [];

        if (isset($filters['status'])) {
            $sql .= ' AND status = ?';
            $params[] = $filters['status'];
        }
        if (isset($filters['role'])) {
            $sql .= ' AND role = ?';
            $params[] = $filters['role'];
        }
        if (isset($filters['q'])) {
            $q = $filters['q'];
            $sql .= " AND (name LIKE CONCAT('%', ?, '%')
                        OR email LIKE CONCAT('%', ?, '%')
                        OR student_no LIKE CONCAT(?, '%'))";
            $params[] = $q;
            $params[] = $q;
            $params[] = $q;
        }
        $sql .= ' ORDER BY name, account_id';

        $rows = DB::connection('lib_members')->select($sql, $params);

        return response()->json($rows);
    }

    /**
     * PATCH /api/accounts/{id}: approve, suspend, reactivate, or close a student account.
     * Sends: { "status": "active" | "suspended" | "deactivated" }
     */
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
            // Lock this student row first (checkout locks it too, so closing cannot race issuing a book).
            $account = $members->selectOne(
                'SELECT account_id, name, email, role, status, student_no
                 FROM account WHERE account_id = ? FOR UPDATE',
                [$id]
            );
            if (! $account) {
                abort(404, 'Member not found.');
            }
            if ($account->role !== 'student') {
                abort(409, 'Librarian accounts cannot be changed here.');
            }

            // A student cannot close their account while they still have open books or unpaid fines.
            if ($status === 'deactivated') {
                $openLoans = $members->selectOne(
                    'SELECT COUNT(*) AS n FROM lib_catalog.loan
                     WHERE account_id = ? AND returned_at IS NULL',
                    [$id]
                )->n;
                if ($openLoans > 0) {
                    abort(409, 'This member still has books out.');
                }

                $unpaidFines = $members->selectOne(
                    'SELECT COUNT(*) AS n FROM lib_catalog.loan_fine_status
                     WHERE account_id = ? AND is_paid = 0',
                    [$id]
                )->n;
                if ($unpaidFines > 0) {
                    abort(409, 'This member has unpaid fines.');
                }
            }

            $oldStatus = $account->status;
            $members->update('UPDATE account SET status = ? WHERE account_id = ?', [$status, $id]);

            // Suspending or closing signs the student out immediately by deleting their login tokens.
            if ($status !== 'active') {
                $members->delete('DELETE FROM personal_access_tokens WHERE tokenable_id = ?', [$id]);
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

            // Record a notification whenever a librarian changes this student's account status.
            if ($status !== $oldStatus) {
                if ($status === 'active' && $oldStatus === 'pending') {
                    $notice = 'Your student library account has been approved. Welcome to the University Library.';
                } elseif ($status === 'active') {
                    $notice = 'Your library account has been reactivated. You can sign in and borrow books again.';
                } elseif ($status === 'suspended') {
                    $notice = 'Your library account was suspended by a librarian. Please visit the library desk.';
                } else {
                    $notice = 'Your library account was closed by a librarian.';
                }
                Notifications::send($members, $id, 'account', $notice);
            }

            $account->status = $status;

            return $account;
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

        $card = LibraryCards::issue($id);
        Notifications::send(
            DB::connection('lib_members'),
            $id,
            'card',
            'A librarian issued you a new library card '.$card->card_no.' (valid until '.$card->expires_on.'). Collect it at the library desk.'
        );

        return response()->json($card, 201);
    }
}
