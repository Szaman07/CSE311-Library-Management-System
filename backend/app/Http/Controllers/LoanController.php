<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Services\LoanReturns;
use App\Services\Notifications;
use Illuminate\Database\Connection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LoanController extends Controller
{
    // The list and the update use the same MariaDB date and the same four rules.
    private const CAN_REQUEST_RENEWAL = "l.returned_at IS NULL AND l.due_date >= CURDATE()
                                         AND l.renewal_count = 0 AND l.renewal_status = 'none'";

    /**
     * GET /api/loans: students see their own loans; librarians see everyone's, or one
     * student's with ?account_id=5. Filters: ?status=open|overdue|returned|due_soon, ?renewal=requested
     */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:open,overdue,returned,due_soon'],
            'renewal' => ['sometimes', 'string', 'in:requested'],
            'account_id' => ['sometimes', 'integer', 'min:1'],
        ]);
        $renewable = self::CAN_REQUEST_RENEWAL;
        $sql = "SELECT l.loan_id, l.account_id, a.name, b.book_id, b.title, c.barcode,
                       l.issued_at, l.due_date, l.returned_at, l.renewal_status, l.renewal_count,
                       ($renewable) AS can_request_renewal,
                       COALESCE(f.days_overdue, 0) AS days_overdue,
                       COALESCE(f.fine_amount, 0) AS fine_amount,
                       COALESCE(f.is_paid, 0) AS fine_paid,
                       COALESCE(f.blocks_borrowing, 0) AS blocks_borrowing,
                       (SELECT COUNT(*) FROM hold AS h WHERE h.book_id = b.book_id
                         AND h.status IN ('waiting', 'ready')) AS waiting
                FROM loan AS l
                JOIN book_copy AS c ON c.copy_id = l.copy_id
                JOIN book AS b ON b.book_id = c.book_id
                JOIN lib_members.account AS a ON a.account_id = l.account_id
                LEFT JOIN loan_fine_status AS f ON f.loan_id = l.loan_id
                WHERE 1 = 1";
        $params = [];
        $me = $request->user();
        // A student sees only their own loans; a librarian may ask for one student's loans.
        if ($me->role === 'librarian') {
            $accountId = $filters['account_id'] ?? null;
        } else {
            $accountId = $me->account_id;
        }
        if ($accountId !== null) {
            $sql .= ' AND l.account_id = ?';
            $params[] = $accountId;
        }
        // ?status= keeps only open, overdue, returned or due-soon loans.
        $status = $filters['status'] ?? '';
        if ($status === 'open') {
            $sql .= ' AND l.returned_at IS NULL';
        } elseif ($status === 'overdue') {
            $sql .= ' AND l.returned_at IS NULL AND l.due_date < CURDATE()';
        } elseif ($status === 'returned') {
            $sql .= ' AND l.returned_at IS NOT NULL';
        } elseif ($status === 'due_soon') {
            $sql .= ' AND l.returned_at IS NULL AND l.due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 3 DAY';
        }
        if (isset($filters['renewal'])) {
            $sql .= " AND l.returned_at IS NULL AND l.renewal_status = 'requested'";
        }
        $sql .= ' ORDER BY l.due_date, l.loan_id';

        return response()->json(DB::connection('lib_catalog')->select($sql, $params));
    }

    /**
     * POST /api/loans: a librarian lends a copy to a student.
     * Sends: { "copy_barcode": "C0001", "student_no": "2211042" }
     */
    public function store(Request $request): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can issue books.');
        $data = $request->validate([
            'copy_barcode' => ['required', 'string', 'max:30'],
            'student_no' => ['required', 'string', 'max:20'],
        ]);

        $db = DB::connection('lib_catalog');
        // One transaction: the loan, the copy and the holds change together or not at all.
        $loan = $db->transaction(function () use ($db, $data) {
            // Lock the student first, so two desks cannot issue a fourth book at the same moment.
            $student = $db->selectOne(
                "SELECT account_id, status FROM lib_members.account
                 WHERE student_no = ? AND role = 'student' FOR UPDATE",
                [Account::fullStudentId($data['student_no'])]   // the first 7 digits are enough
            );
            if (! $student) {
                abort(404, 'No student has this student ID.');
            }
            if ($student->status !== 'active') {
                abort(409, 'This account is '.$student->status.'.');
            }

            // Lock the copy and its book, so two desks agree on which copies are still on the shelf.
            $copy = $db->selectOne(
                'SELECT c.copy_id, b.book_id, b.title, c.barcode, c.status FROM book_copy AS c
                 JOIN book AS b ON b.book_id = c.book_id WHERE c.barcode = ? FOR UPDATE',
                [$data['copy_barcode']]
            );
            if (! $copy) {
                abort(404, 'No copy has this barcode.');
            }
            $this->checkBorrowingLimit($db, $student->account_id);
            if ($copy->status !== 'available') {
                abort(409, 'This copy is not on the shelf (it is '.$copy->status.').');
            }

            // One copy of a book per student.
            $sameBook = $db->selectOne(
                'SELECT c.barcode FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
                 WHERE l.account_id = ? AND c.book_id = ? AND l.returned_at IS NULL',
                [$student->account_id, $copy->book_id]
            );
            if ($sameBook) {
                abort(409, 'This student already has this book (copy '.$sameBook->barcode.').');
            }

            $db->insert(
                'INSERT INTO loan (copy_id, account_id, due_date) VALUES (?, ?, CURDATE() + INTERVAL 14 DAY)',
                [$copy->copy_id, $student->account_id]
            );
            $loanId = $db->getPdo()->lastInsertId();
            $db->update("UPDATE book_copy SET status = 'on_loan' WHERE copy_id = ?", [$copy->copy_id]);
            $holdFulfilled = $this->updateHoldsAfterIssue($db, (int) $copy->book_id, $copy->title, (int) $student->account_id);

            $loan = $db->selectOne('SELECT * FROM loan WHERE loan_id = ?', [$loanId]);
            $notice = 'Issued “'.$copy->title.'” (copy '.$copy->barcode.'). Due '.$loan->due_date.'.';
            if ($holdFulfilled) {
                $notice .= ' Your hold is now fulfilled.';
            }
            Notifications::send($db, (int) $student->account_id, 'loan', $notice);

            return $loan;
        }, 3);

        return response()->json($loan, 201);
    }

    // A student cannot borrow with a 31+ day overdue fine unpaid, or with 3 books already out.
    private function checkBorrowingLimit(Connection $db, int $accountId): void
    {
        $blocking = $db->selectOne(
            'SELECT COUNT(*) AS n FROM loan_fine_status WHERE account_id = ? AND blocks_borrowing = 1',
            [$accountId]
        )->n;
        if ($blocking > 0) {
            abort(409, 'Borrowing is blocked: a loan is 31+ days overdue and unpaid.');
        }

        $openLoans = $db->selectOne(
            'SELECT COUNT(*) AS n FROM loan WHERE account_id = ? AND returned_at IS NULL',
            [$accountId]
        )->n;
        if ($openLoans >= 3) {
            abort(409, 'This student already has 3 books out.');
        }
    }

    // The student's own hold on this book is done. If that was the last copy on the shelf,
    // the other students' holds go back to waiting and each of them is notified.
    private function updateHoldsAfterIssue(Connection $db, int $bookId, string $bookTitle, int $accountId): bool
    {
        $fulfilled = $db->update(
            "UPDATE hold SET status = 'fulfilled'
             WHERE book_id = ? AND account_id = ? AND status IN ('waiting', 'ready')",
            [$bookId, $accountId]
        );

        $onShelf = $db->selectOne(
            "SELECT COUNT(*) AS n FROM book_copy WHERE book_id = ? AND status = 'available'",
            [$bookId]
        )->n;
        if ($onShelf == 0) {
            Notifications::notifyHolders(
                $db,
                $bookId,
                'ready',
                'Hold back to waiting: the last available copy of “'.$bookTitle.'” was borrowed. You will be notified when another copy returns.'
            );
            $db->update("UPDATE hold SET status = 'waiting' WHERE book_id = ? AND status = 'ready'", [$bookId]);
        }

        return $fulfilled > 0;
    }

    /**
     * PATCH /api/loans/{id}/return: a librarian takes a copy back.
     * If the loan is overdue, the fine is recorded (and any 31+ day card reissued) in the same transaction.
     */
    public function markReturned(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can return books.');

        $result = LoanReturns::settle($id, (int) $request->user()->account_id, false);
        $loan = $result['loan'];
        $loan->fine_amount = $result['fine_amount'];
        $loan->replaced_card = $result['replaced_card'];
        $loan->new_card = $result['new_card'];

        return response()->json($loan);
    }

    /**
     * PATCH /api/loans/{id}/renewal: a student asks to keep their book 14 more days.
     */
    public function requestRenewal(Request $request, int $id): JsonResponse
    {
        $me = $request->user();
        $db = DB::connection('lib_catalog');

        $loan = $db->selectOne(
            'SELECT loan_id FROM loan WHERE loan_id = ? AND account_id = ?',
            [$id, $me->account_id]
        );
        if (! $loan) {
            abort(404, 'You have no loan with this number.');
        }

        // One UPDATE checks every rule: still out, not overdue, never renewed, not asked yet.
        $renewable = self::CAN_REQUEST_RENEWAL;
        $changed = $db->update(
            "UPDATE loan AS l SET renewal_status = 'requested'
             WHERE l.loan_id = ? AND $renewable",
            [$id]
        );
        if ($changed === 0) {
            abort(409, 'This loan cannot be renewed (returned, overdue, renewed or asked).');
        }

        return response()->json($db->selectOne('SELECT * FROM loan WHERE loan_id = ?', [$id]));
    }

    /**
     * PATCH /api/loans/{id}/renewal/verdict: a librarian answers a renewal request.
     * Sends: { "decision": "approved" }   (or "declined")
     */
    public function renewalVerdict(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can answer renewal requests.');

        $data = $request->validate([
            'decision' => ['required', 'in:approved,declined'],
        ]);

        $db = DB::connection('lib_catalog');
        $updated = $db->transaction(function () use ($db, $id, $data) {
            $info = $db->selectOne(
                'SELECT l.loan_id, l.account_id, b.title, c.barcode
                 FROM loan AS l
                 JOIN book_copy AS c ON c.copy_id = l.copy_id
                 JOIN book AS b ON b.book_id = c.book_id
                 WHERE l.loan_id = ? FOR UPDATE',
                [$id]
            );
            if (! $info) {
                abort(404, 'Loan not found.');
            }

            if ($data['decision'] === 'approved') {
                $changed = $db->update(
                    "UPDATE loan SET renewal_status = 'approved', renewal_count = 1,
                                     due_date = due_date + INTERVAL 14 DAY
                     WHERE loan_id = ? AND returned_at IS NULL AND renewal_status = 'requested'",
                    [$id]
                );
            } else {
                $changed = $db->update(
                    "UPDATE loan SET renewal_status = 'declined'
                     WHERE loan_id = ? AND returned_at IS NULL AND renewal_status = 'requested'",
                    [$id]
                );
            }
            if ($changed === 0) {
                abort(409, 'No renewal request is waiting for this loan.');
            }

            $loan = $db->selectOne('SELECT * FROM loan WHERE loan_id = ?', [$id]);
            if ($data['decision'] === 'approved') {
                $notice = 'Renewal approved for “'.$info->title.'” (copy '.$info->barcode.'). New due date: '.$loan->due_date.'.';
            } else {
                $notice = 'Renewal declined for “'.$info->title.'” (copy '.$info->barcode.'). Due date remains '.$loan->due_date.'.';
            }
            Notifications::send($db, (int) $info->account_id, 'loan', $notice);

            return $loan;
        }, 3);

        return response()->json($updated);
    }
}
