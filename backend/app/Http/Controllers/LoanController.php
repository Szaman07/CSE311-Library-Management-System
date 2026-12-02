<?php

namespace App\Http\Controllers;

use Illuminate\Database\Connection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LoanController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:open,overdue,returned,due_soon'],
            'renewal' => ['sometimes', 'string', 'in:requested'],
            'account_id' => ['sometimes', 'integer', 'min:1'],
        ]);
        $sql = "SELECT l.loan_id, l.account_id, a.name, b.book_id, b.title, c.barcode,
                       l.issued_at, l.due_date, l.returned_at, l.renewal_status, l.renewal_count,
                       (SELECT COUNT(*) FROM hold AS h WHERE h.book_id = b.book_id
                         AND h.status IN ('waiting', 'ready')) AS waiting
                FROM loan AS l
                JOIN book_copy AS c ON c.copy_id = l.copy_id
                JOIN book AS b ON b.book_id = c.book_id
                JOIN lib_members.account AS a ON a.account_id = l.account_id
                WHERE 1 = 1";
        $params = [];
        $me = $request->user();
        $accountId = $me->role === 'librarian' ? ($filters['account_id'] ?? null) : $me->account_id;
        if ($accountId !== null) {
            $sql .= ' AND l.account_id = ?';
            $params[] = $accountId;
        }
        $sql .= match ($filters['status'] ?? null) {
            'open' => ' AND l.returned_at IS NULL',
            'overdue' => ' AND l.returned_at IS NULL AND l.due_date < CURDATE()',
            'returned' => ' AND l.returned_at IS NOT NULL',
            'due_soon' => ' AND l.returned_at IS NULL AND l.due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 3 DAY',
            default => '',
        };
        if (isset($filters['renewal'])) {
            $sql .= " AND l.renewal_status = 'requested'";
        }
        $sql .= ' ORDER BY l.due_date, l.loan_id';

        return response()->json(DB::connection('lib_catalog')->select($sql, $params));
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->role === 'librarian', 403, 'Only librarians can issue books.');
        $data = $request->validate([
            'copy_barcode' => ['required', 'string', 'max:30'],
            'student_no' => ['required', 'string', 'max:20'],
        ]);

        $db = DB::connection('lib_catalog');
        $loan = $db->transaction(function () use ($db, $data) {
            // Lock the borrower before checking the limit so two desks cannot issue a fourth book.
            $student = $db->selectOne(
                "SELECT account_id, status FROM lib_members.account
                 WHERE student_no = ? AND role = 'student' FOR UPDATE",
                [$data['student_no']]
            );
            abort_unless($student, 404, 'No student has this student number.');
            abort_if($student->status !== 'active', 409, 'This account is '.$student->status.'.');

            // Lock the title as well as the copy before counting shelf stock. Loans for different
            // copies of this title must agree on when the last available copy was taken.
            $copy = $db->selectOne(
                'SELECT c.copy_id, b.book_id, c.status FROM book_copy AS c
                 JOIN book AS b ON b.book_id = c.book_id WHERE c.barcode = ? FOR UPDATE',
                [$data['copy_barcode']]
            );
            abort_unless($copy, 404, 'No copy has this barcode.');
            $this->checkBorrowingLimit($db, $student->account_id);
            abort_if($copy->status !== 'available', 409, 'This copy is not on the shelf (it is '.$copy->status.').');

            $loanId = $db->table('loan')->insertGetId([
                'copy_id' => $copy->copy_id,
                'account_id' => $student->account_id,
                'due_date' => DB::raw('CURDATE() + INTERVAL 14 DAY'),
            ]);
            $db->table('book_copy')->where('copy_id', $copy->copy_id)->update(['status' => 'on_loan']);
            $this->updateHoldsAfterIssue($db, $copy->book_id, $student->account_id);

            return $db->table('loan')->where('loan_id', $loanId)->first();
        }, 3);

        return response()->json($loan, 201);
    }

    private function checkBorrowingLimit(Connection $db, int $accountId): void
    {
        $blocked = $db->table('loan_fine_status')->where('account_id', $accountId)
            ->where('blocks_borrowing', 1)->exists();
        abort_if($blocked, 409, 'Borrowing is blocked: a loan is 31+ days overdue and unpaid.');

        $openLoans = $db->table('loan')->where('account_id', $accountId)
            ->whereNull('returned_at')->count();
        abort_if($openLoans >= 3, 409, 'This student already has 3 books out.');
    }

    private function updateHoldsAfterIssue(Connection $db, int $bookId, int $accountId): void
    {
        $db->table('hold')->where('book_id', $bookId)->where('account_id', $accountId)
            ->whereIn('status', ['waiting', 'ready'])->update(['status' => 'fulfilled']);

        $anotherCopyAvailable = $db->table('book_copy')->where('book_id', $bookId)
            ->where('status', 'available')->exists();
        if (! $anotherCopyAvailable) {
            $db->table('hold')->where('book_id', $bookId)->where('status', 'ready')
                ->update(['status' => 'waiting']);
        }
    }

    public function markReturned(Request $request, int $id): JsonResponse
    {
        abort_unless($request->user()->role === 'librarian', 403, 'Only librarians can return books.');

        $db = DB::connection('lib_catalog');
        $loan = $db->transaction(function () use ($db, $id) {
            $current = $db->selectOne(
                'SELECT l.copy_id, l.returned_at, b.book_id FROM loan AS l
                 JOIN book_copy AS c ON c.copy_id = l.copy_id
                 JOIN book AS b ON b.book_id = c.book_id WHERE l.loan_id = ? FOR UPDATE',
                [$id]
            );
            abort_unless($current, 404, 'Loan not found.');
            abort_if($current->returned_at !== null, 409, 'This loan has already been returned.');

            $db->table('loan')->where('loan_id', $id)->update(['returned_at' => DB::raw('NOW()')]);
            $db->table('book_copy')->where('copy_id', $current->copy_id)->update(['status' => 'available']);
            $db->table('hold')->where('book_id', $current->book_id)->where('status', 'waiting')
                ->update(['status' => 'ready']);

            return $db->table('loan')->where('loan_id', $id)->first();
        }, 3);

        return response()->json($loan);
    }
}
