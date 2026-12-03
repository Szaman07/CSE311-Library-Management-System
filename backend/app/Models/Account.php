<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

// A person who can sign in: one row of lib_members.account.
class Account extends Authenticatable
{
    // Lets an account create sign-in tokens (stored in lib_members.personal_access_tokens).
    use HasApiTokens;

    protected $connection = 'lib_members';
    protected $table = 'account';
    protected $primaryKey = 'account_id';

    // The table has created_at but no updated_at, so Laravel must not fill them.
    public $timestamps = false;

    // Never send the password hash back in JSON.
    protected $hidden = ['password_hash'];

    // Every NSU student ID here ends in 642 (for example 2211042642), so students may type
    // only the first 7 digits. This adds the 642; a full 10-digit ID is left as it is.
    public static function fullStudentId(string $typed): string
    {
        $typed = trim($typed);
        if (strlen($typed) === 7) {
            return $typed.'642';
        }

        return $typed;
    }
}
