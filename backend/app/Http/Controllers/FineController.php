<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FineController extends Controller
{
    /**
     * GET /api/fines: students see their own fines, librarians see all.
     * Filter: ?status=unpaid, ?status=paid or ?status=blocking
     */
    public function index(Request $request): JsonResponse
    {
        $me = $request->user();

        $sql = "SELECT f.loan_id, f.account_id, a.name, a.student_no, b.title, c.barcode,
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
        $sql .= " ORDER BY f.days_overdue DESC";

        $rows = DB::connection('lib_catalog')->select($sql, $params);

        return response()->json($rows);
    }

    /**
     * POST /api/fines: a librarian records that a fine was paid.
     * Sends: { "loan_id": 4 }
     *
     * Paying a fine for a loan 31 or more days overdue also reissues the
     * student's library card: the old card becomes 'replaced' and a new one
     * is issued, in the same transaction as the payment.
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

        $db = DB::connection('lib_members');

        // One transaction: the payment row and the card swap happen together or not at all.
        $paid = $db->transaction(function () use ($db, $data, $me) {
            // Lock the loan and its borrower, so two desks cannot pay the same fine
            // or swap the same student's card at the same moment.
            $borrower = $db->selectOne(
                'SELECT a.account_id FROM lib_catalog.loan AS l
                 JOIN account AS a ON a.account_id = l.account_id
                 WHERE l.loan_id = ? FOR UPDATE',
                [$data['loan_id']]
            );

            // The amount comes from the view, never from the page.
            $fine = $db->selectOne(
                'SELECT * FROM lib_catalog.loan_fine_status WHERE loan_id = ?',
                [$data['loan_id']]
            );
            if (! $borrower || ! $fine) {
                abort(404, 'This loan has no fine.');
            }
            if ($fine->is_paid) {
                abort(409, 'This fine has already been paid.');
            }

            $db->insert(
                'INSERT INTO fine (loan_id, amount, received_by) VALUES (?, ?, ?)',
                [$fine->loan_id, $fine->fine_amount, $me->account_id]
            );

            // Only a 31+ day unpaid fine blocks the student. The card is reissued
            // when this payment clears the last such fine.
            $stillBlocked = $db->selectOne(
                'SELECT COUNT(*) AS n FROM lib_catalog.loan_fine_status
                 WHERE account_id = ? AND blocks_borrowing = 1',
                [$fine->account_id]
            )->n > 0;

            $replacedCard = null;
            $newCard = null;
            if ($fine->blocks_borrowing && ! $stillBlocked) {
                $replacedCard = $db->selectOne(
                    "SELECT card_no FROM library_card WHERE account_id = ? AND status = 'active'",
                    [$fine->account_id]
                )?->card_no;

                // Card numbers look like LIB-0005-2: the member's number, then which card it is.
                $cardsSoFar = $db->selectOne(
                    'SELECT COUNT(*) AS n FROM library_card WHERE account_id = ?',
                    [$fine->account_id]
                )->n;
                $cardNo = 'LIB-'.str_pad((string) $fine->account_id, 4, '0', STR_PAD_LEFT).'-'.($cardsSoFar + 1);

                // The old card must stop being active first: only one active card is allowed.
                $db->update(
                    "UPDATE library_card SET status = 'replaced'
                     WHERE account_id = ? AND status = 'active'",
                    [$fine->account_id]
                );
                $db->insert(
                    'INSERT INTO library_card (card_no, account_id, issued_on, expires_on)
                     VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 1 YEAR)',
                    [$cardNo, $fine->account_id]
                );
                $newCard = $db->selectOne(
                    'SELECT card_no, issued_on, expires_on FROM library_card WHERE card_no = ?',
                    [$cardNo]
                );
            }

            $status = $db->selectOne(
                'SELECT * FROM lib_catalog.loan_fine_status WHERE loan_id = ?',
                [$fine->loan_id]
            );

            return (array) $status + ['replaced_card' => $replacedCard, 'new_card' => $newCard];
        });

        return response()->json($paid, 201);
    }
}
