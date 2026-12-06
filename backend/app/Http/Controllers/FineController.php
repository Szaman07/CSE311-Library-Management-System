<?php

namespace App\Http\Controllers;

use App\Services\LoanReturns;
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
            $params[] = $who;
            $params[] = $who;
        }
        $sql .= " ORDER BY f.days_overdue DESC";

        $rows = DB::connection('lib_catalog')->select($sql, $params);

        return response()->json($rows);
    }

    /**
     * POST /api/fines: a librarian returns an overdue copy and records its fine payment together.
     * Sends: { "loan_id": 4 }
     *
     * Runs in one transaction (LoanReturns::settle): puts the copy back on the shelf, marks
     * waiting holds ready, inserts the payment into lib_members.fine, and reissues the library
     * card when the student's last 31+ day fine is settled.
     */
    public function store(Request $request): JsonResponse
    {
        $me = $request->user();
        $this->requireLibrarian($request, 'Only librarians can record payments.');

        // Checks the input. If it fails, Laravel answers 422 with the bad fields.
        $data = $request->validate([
            'loan_id' => ['required', 'integer'],
        ]);

        $result = LoanReturns::settle((int) $data['loan_id'], (int) $me->account_id, true);
        $paid = $result['fine'];
        $paid->copy_returned = $result['copy_returned'];
        $paid->replaced_card = $result['replaced_card'];
        $paid->new_card = $result['new_card'];

        return response()->json($paid, 201);
    }
}
