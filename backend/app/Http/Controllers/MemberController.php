<?php

namespace App\Http\Controllers;

use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MemberController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->role === 'librarian', 403, 'Only librarians can see members.');
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:pending,active,suspended,deactivated'],
            'role' => ['sometimes', 'string', 'in:student,librarian'],
        ]);
        $members = Account::query()->select('account_id', 'name', 'email', 'role', 'status',
            'student_no', 'phone', 'last_login_at');
        foreach ($filters as $field => $value) {
            $members->where($field, $value);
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
}
