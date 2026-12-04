<?php

namespace App\Http\Controllers;

use Illuminate\Database\Connection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FineController extends Controller
{
    /**
     * GET /api/fines: students see their own fines, librarians see all.
     * Filters: ?status=unpaid, ?status=paid or ?status=blocking;
     *          librarians also ?student=2211045 (the first digits of a student ID) or a name.
     */
    public function index(Request $request): JsonResponse
    {
        $me = $request->user();

        $sql = "SELECT f.loan_id, f.account_id, a.name, a.student_no, b.book_id, b.title, c.barcode,
                       f.due_date, f.returned_at, f.days_overdue,
                       f.fine_amount, f.is_paid, f.blocks_borrowing
                FROM loan_fine_status AS f
                JOIN loan AS l ON l.loan_id = f.loan_id
                JOIN book_copy AS c ON c.copy_id = l.copy_id
                JOIN book AS b ON b.book_id = c.book_id
                JOIN lib_members.account AS a ON a.account_id = f.account_id
                WHERE 1 = 1";
        $params = [];

        // Students only see their own fines.
        if ($me->role === 'student') {
            $sql .= " AND f.account_id = ?";
            $params[] = $me->account_id;
        }

        $status = $request->query('status');
        if ($status === 'unpaid') {
            $sql .= " AND f.is_paid = 0";
        } elseif ($status === 'paid') {
            $sql .= " AND f.is_paid = 1";
        } elseif ($status === 'blocking') {
            $sql .= " AND f.blocks_borrowing = 1";
        }
        // Librarians can look at one student's fines.
        if ($me->role === 'librarian' && $request->filled('student')) {
            $who = $request->query('student');
            $sql .= " AND (a.student_no LIKE CONCAT(?, '%') OR a.name LIKE CONCAT('%', ?, '%'))";
            array_push($params, $who, $who);
        }
        $sql .= " ORDER BY f.days_overdue DESC";

        $rows = DB::connection('lib_catalog')->select($sql, $params);

        return response()->json($rows);
    }

    /**
     * POST /api/fines: a librarian records that a fine was paid.
     * Sends: { "loan_id": 4 }
     *
     * The book must be back first: until then the fine is still growing.
     * Paying a fine for a loan 31 or more days overdue also reissues the
     * student's library card, in the same transaction as the payment.
     */
    public function store(Request $request): JsonResponse
    {
        $me = $request->user();
        if ($me->role !== 'librarian') {
            abort(403, 'Only librarians can record payments.');
        }

        // Checks the input. If it fails, Laravel answers 422 with the bad fields.
        $data = $request->validate([
            'loan_id' => ['required', 'integer'],
        ]);
        $loanId = $data['loan_id'];

        $db = DB::connection('lib_members');

        // One transaction: the payment and the card swap happen together or not at all.
        $answer = $db->transaction(function () use ($db, $loanId, $me) {
            // Lock the loan and its borrower, so two desks cannot pay the same fine at once.
            $borrower = $db->selectOne(
                'SELECT a.account_id FROM lib_catalog.loan AS l
                 JOIN account AS a ON a.account_id = l.account_id
                 WHERE l.loan_id = ? FOR UPDATE',
                [$loanId]
            );

            // The amount comes from the view, never from the page.
            $fine = $db->selectOne(
                'SELECT * FROM lib_catalog.loan_fine_status WHERE loan_id = ?',
                [$loanId]
            );
            if (! $borrower || ! $fine) {
                abort(404, 'This loan has no fine.');
            }
            if ($fine->is_paid) {
                abort(409, 'This fine has already been paid.');
            }
            if ($fine->returned_at === null) {
                abort(409, 'Return the book first: its fine grows until it comes back.');
            }

            // Record the payment.
            $db->insert(
                'INSERT INTO fine (loan_id, amount, received_by) VALUES (?, ?, ?)',
                [$loanId, $fine->fine_amount, $me->account_id]
            );

            // How many fines still block this student's borrowing?
            $stillBlocking = $db->selectOne(
                'SELECT COUNT(*) AS n FROM lib_catalog.loan_fine_status
                 WHERE account_id = ? AND blocks_borrowing = 1',
                [$fine->account_id]
            )->n;

            // A 31+ day fine blocked the card. Paying the last one reissues it.
            $cards = ['replaced_card' => null, 'new_card' => null];
            if ($fine->blocks_borrowing && $stillBlocking == 0) {
                $cards = $this->reissueCard($db, $fine->account_id);
            }

            // Read the fine again: it is now paid.
            $paid = $db->selectOne(
                'SELECT * FROM lib_catalog.loan_fine_status WHERE loan_id = ?',
                [$loanId]
            );

            return [
                'loan_id' => $paid->loan_id,
                'account_id' => $paid->account_id,
                'due_date' => $paid->due_date,
                'returned_at' => $paid->returned_at,
                'days_overdue' => $paid->days_overdue,
                'fine_amount' => $paid->fine_amount,
                'is_paid' => $paid->is_paid,
                'blocks_borrowing' => $paid->blocks_borrowing,
                'replaced_card' => $cards['replaced_card'],
                'new_card' => $cards['new_card'],
            ];
        });

        return response()->json($answer, 201);
    }

    /**
     * Replaces a student's active card with a new one.
     * Runs inside the payment's transaction, so it is undone if anything fails.
     */
    private function reissueCard(Connection $db, int $accountId): array
    {
        // The number of the card being replaced (a student may have none).
        $oldCardNo = null;
        $oldCard = $db->selectOne(
            "SELECT card_no FROM library_card WHERE account_id = ? AND status = 'active'",
            [$accountId]
        );
        if ($oldCard) {
            $oldCardNo = $oldCard->card_no;
        }

        // Card numbers look like LIB-0005-2: the member's number, then which card it is.
        $cardsSoFar = $db->selectOne(
            'SELECT COUNT(*) AS n FROM library_card WHERE account_id = ?',
            [$accountId]
        )->n;
        $newCardNo = 'LIB-'.str_pad((string) $accountId, 4, '0', STR_PAD_LEFT).'-'.($cardsSoFar + 1);

        // The old card must stop being active first: only one active card is allowed.
        $db->update(
            "UPDATE library_card SET status = 'replaced'
             WHERE account_id = ? AND status = 'active'",
            [$accountId]
        );
        $db->insert(
            'INSERT INTO library_card (card_no, account_id, issued_on, expires_on)
             VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 1 YEAR)',
            [$newCardNo, $accountId]
        );

        $newCard = $db->selectOne(
            'SELECT card_no, issued_on, expires_on FROM library_card WHERE card_no = ?',
            [$newCardNo]
        );

        return ['replaced_card' => $oldCardNo, 'new_card' => $newCard];
    }
}
