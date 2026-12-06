<?php

namespace App\Services;

use Illuminate\Database\Connection;

// Writes student notifications into lib_members.notification on whichever DB connection
// is already running the transaction, so each message commits or rolls back with the action.
class Notifications
{
    public static function send(Connection $db, int $accountId, string $category, string $message): void
    {
        $db->insert(
            'INSERT INTO lib_members.notification (account_id, category, message) VALUES (?, ?, ?)',
            [$accountId, $category, $message]
        );
    }

    /**
     * Notify every student whose hold on a book is about to change status (waiting <-> ready).
     * Call this right BEFORE updating the hold rows so only affected students are notified.
     */
    public static function notifyHolders(Connection $db, int $bookId, string $oldStatus, string $message): void
    {
        $holders = $db->select(
            'SELECT account_id FROM lib_catalog.hold WHERE book_id = ? AND status = ?',
            [$bookId, $oldStatus]
        );
        foreach ($holders as $holder) {
            self::send($db, (int) $holder->account_id, 'hold', $message);
        }
    }
}
