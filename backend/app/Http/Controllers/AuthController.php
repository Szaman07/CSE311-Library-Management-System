<?php

namespace App\Http\Controllers;

use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    /**
     * POST /api/auth/login: answers a token, which every later request sends back.
     * Sends: { "email": "...", "password": "..." }
     * Answers: { "token": "...", "account": { ... } }
     */
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        // Hash::check compares the password with the stored bcrypt hash.
        $account = Account::where('email', $data['email'])->first();
        if (! $account || ! Hash::check($data['password'], $account->password_hash)) {
            abort(401, 'Wrong email or password.');
        }

        // Only active accounts may sign in.
        if ($account->status !== 'active') {
            abort(403, 'This account is '.$account->status.'.');
        }

        $account->last_login_at = DB::raw('NOW()');
        $account->save();

        // A new token for this login. Laravel stores only a hash of it.
        $token = $account->createToken('login')->plainTextToken;

        // refresh() reads the row again, so the answer shows the new last_login_at.
        return response()->json([
            'token' => $token,
            'account' => $account->refresh(),
        ]);
    }

    /**
     * POST /api/auth/register: a student signs up.
     * The account stays pending until a librarian approves it.
     */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:150', 'unique:lib_members.account,email'],
            'password' => ['required', 'string', 'min:8'],
            'student_no' => [
                'required', 'string', 'max:20', 'unique:lib_members.account,student_no',
            ],
            'phone' => ['nullable', 'string', 'max:20'],
        ]);

        $account = new Account;
        $account->name = $data['name'];
        $account->email = $data['email'];
        $account->student_no = $data['student_no'];
        $account->phone = $data['phone'] ?? null;
        $account->password_hash = Hash::make($data['password']);
        $account->save();

        // Read the role and status that MariaDB assigned to the new student.
        return response()->json($account->refresh(), 201);
    }

    /**
     * POST /api/auth/logout
     */
    public function logout(Request $request): Response
    {
        // Deletes the token this request was sent with, so it stops working.
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    /**
     * GET /api/me: my account, my active card, and whether I may borrow.
     */
    public function me(Request $request): JsonResponse
    {
        $me = $request->user();

        $card = DB::connection('lib_members')->table('library_card')
            ->where('account_id', $me->account_id)->where('status', 'active')
            ->first(['card_no', 'expires_on']);
        $catalog = DB::connection('lib_catalog');
        $openLoans = $catalog->table('loan')->where('account_id', $me->account_id)
            ->whereNull('returned_at')->count();
        $blocked = $catalog->table('loan_fine_status')->where('account_id', $me->account_id)
            ->where('blocks_borrowing', 1)->exists();

        return response()->json($me->toArray() + [
            'card' => $card,
            'open_loans' => $openLoans,
            'borrowing_blocked' => $blocked ? 1 : 0,
        ]);
    }

    /**
     * PATCH /api/me: change my phone number or my password.
     * Sends: { "phone": "..." } and/or { "password": "..." }
     */
    public function updateMe(Request $request): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'password' => ['sometimes', 'string', 'min:8'],
        ]);

        $me = $request->user();
        DB::connection('lib_members')->transaction(function () use ($me, $data) {
            if (array_key_exists('phone', $data)) {
                $me->phone = $data['phone'];
            }
            if (isset($data['password'])) {
                $me->password_hash = Hash::make($data['password']);
                $me->tokens()->where('id', '!=', $me->currentAccessToken()->id)->delete();
            }
            $me->save();
        });

        return response()->json($me->refresh());
    }
}
