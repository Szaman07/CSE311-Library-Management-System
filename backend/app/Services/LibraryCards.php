<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

// Issuing a library card. Used by the Members page (POST /api/accounts/{id}/cards) and when
// a librarian reissues a card for a student's card request.
class LibraryCards
{
    /**
     * Gives a student a new card; their old active card (if any) becomes 'replaced'.
     * Answers the new card. Stops with 404 or 409 when the account cannot get a card.
     */
    public static function issue(int $accountId): object
    {
        $db = DB::connection('lib_members');

        return $db->transaction(function () use ($db, $accountId) {
            $account = $db->selectOne(
                'SELECT account_id, role, status FROM account WHERE account_id = ? FOR UPDATE',
                [$accountId]
            );
            if (! $account) {
                abort(404, 'Member not found.');
            }
            if ($account->role !== 'student') {
                abort(409, 'Only students get library cards.');
            }
            if ($account->status !== 'active') {
                abort(409, 'Only active members can get a card.');
            }

            // Card numbers look like LIB-0002-2: 4-digit member ID, then how many cards they have had.
            $cardsSoFar = $db->selectOne(
                'SELECT COUNT(*) AS n FROM library_card WHERE account_id = ?',
                [$accountId]
            )->n;
            $paddedId = str_pad((string) $accountId, 4, '0', STR_PAD_LEFT);
            $cardNo = 'LIB-'.$paddedId.'-'.($cardsSoFar + 1);

            // The old card must stop being active first: only one active card is allowed.
            $db->update(
                "UPDATE library_card SET status = 'replaced'
                 WHERE account_id = ? AND status = 'active'",
                [$accountId]
            );
            $db->insert(
                'INSERT INTO library_card (card_no, account_id, issued_on, expires_on)
                 VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 1 YEAR)',
                [$cardNo, $accountId]
            );

            return $db->selectOne(
                'SELECT card_no, account_id, issued_on, expires_on, status
                 FROM library_card WHERE card_no = ?',
                [$cardNo]
            );
        });
    }
}
