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
     * Sends: { "login": "2211042", "password": "..." }
     *   login = a student ID (the first 7 digits, or all 10) or a librarian's email.
     * Answers: { "token": "...", "account": { ... } }
     */
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'login' => ['required', 'string', 'max:150'],
            'password' => ['required', 'string'],
        ]);

        // An @ means an email address (librarians); anything else is a student ID.
        if (str_contains($data['login'], '@')) {
            $account = Account::where('email', trim($data['login']))->first();
        } else {
            $account = Account::where('student_no', Account::fullStudentId($data['login']))->first();
        }

        // Hash::check compares the password with the stored bcrypt hash.
        if (! $account || ! Hash::check($data['password'], $account->password_hash)) {
            abort(401, 'Wrong student ID, email or password.');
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
     * student_no may be the first 7 digits (2211042); it is stored in full (2211042642).
     */
    public function register(Request $request): JsonResponse
    {
        $request->merge(['student_no' => Account::fullStudentId((string) $request->input('student_no'))]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:150', 'unique:lib_members.account,email'],
            'password' => ['required', 'string', 'min:8'],
            // An NSU student ID: 2, then 1 to 6, then 1 to 3, four digits, and 642.
            'student_no' => [
                'required', 'string', 'regex:/^2[1-6][1-3][0-9]{4}642$/', 'unique:lib_members.account,student_no',
            ],
            'phone' => ['nullable', 'string', 'max:20'],
        ], [
            'student_no.regex' => 'A student ID looks like 2211042642: 2, then 1 to 6, then 1 to 3, four digits, and 642.',
            'student_no.unique' => 'This student ID is already registered.',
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

        $members = DB::connection('lib_members');
        $card = $members->selectOne(
            "SELECT card_no, expires_on FROM library_card
             WHERE account_id = ? AND status = 'active'",
            [$me->account_id]
        );
        $unreadNotifications = $members->selectOne(
            'SELECT COUNT(*) AS n FROM notification
             WHERE account_id = ? AND is_read = 0',
            [$me->account_id]
        )->n;

        $catalog = DB::connection('lib_catalog');
        $openLoans = $catalog->selectOne(
            'SELECT COUNT(*) AS n FROM loan
             WHERE account_id = ? AND returned_at IS NULL',
            [$me->account_id]
        )->n;
        $blockingFines = $catalog->selectOne(
            'SELECT COUNT(*) AS n FROM loan_fine_status
             WHERE account_id = ? AND blocks_borrowing = 1',
            [$me->account_id]
        )->n;

        $result = $me->toArray();
        $result['card'] = $card;
        $result['open_loans'] = $openLoans;
        $result['unread_notifications'] = (int) $unreadNotifications;
        if ($blockingFines > 0) {
            $result['borrowing_blocked'] = 1;
        } else {
            $result['borrowing_blocked'] = 0;
        }

        return response()->json($result);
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
                // Keep this login working; sign out all other devices.
                $currentTokenId = $me->currentAccessToken()->id;
                $me->tokens()->where('id', '!=', $currentTokenId)->delete();
            }
            $me->save();
        });

        return response()->json($me->refresh());
    }
}
