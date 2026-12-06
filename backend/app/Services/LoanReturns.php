<?php

namespace App\Services;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;

/**
 * Returns a copy to the shelf and settles any overdue fine in one transaction.
 *
 * Used by both Circulation (PATCH /api/loans/{id}/return) and Fines (POST /api/fines)
 * so an overdue book can never be returned without recording its fine, and recording
 * a fine on a book that is still out puts the copy back on the shelf at the same time.
 */
class LoanReturns
{
    /**
     * One transaction across lib_catalog and lib_members:
     *   1. Return the copy (if still out): set returned_at, put the copy back on the shelf,
     *      and mark waiting holds ready.
     *   2. If the loan is overdue and unpaid: record the payment in lib_members.fine.
     *   3. If that cleared the student's last 31+ day blocking fine: reissue their library card.
     *
     * When $requireFine is true (POST /api/fines), on-time loans answer 404 and already-paid
     * fines answer 409. When false (PATCH /api/loans/{id}/return), already-returned loans
     * answer 409.
     */
    public static function settle(int $loanId, int $librarianId, bool $requireFine = false): array
    {
        $db = DB::connection('lib_catalog');

        return $db->transaction(function () use ($db, $loanId, $librarianId, $requireFine) {
            // Find the borrower first, then lock the borrower before the loan and copy.
            // Checkout (LoanController::store) locks in the same order, so desks never deadlock.
            $owner = $db->selectOne(
                'SELECT account_id FROM loan WHERE loan_id = ?',
                [$loanId]
            );
            if (! $owner) {
                if ($requireFine) {
                    abort(404, 'This loan has no fine.');
                }
                abort(404, 'Loan not found.');
            }
            $db->selectOne(
                'SELECT account_id FROM lib_members.account WHERE account_id = ? FOR UPDATE',
                [$owner->account_id]
            );

            $current = $db->selectOne(
                'SELECT l.loan_id, l.account_id, l.copy_id, l.returned_at, c.book_id, c.barcode, b.title
                 FROM loan AS l
                 JOIN book_copy AS c ON c.copy_id = l.copy_id
                 JOIN book AS b ON b.book_id = c.book_id
                 WHERE l.loan_id = ? FOR UPDATE',
                [$loanId]
            );
            if (! $current) {
                if ($requireFine) {
                    abort(404, 'This loan has no fine.');
                }
                abort(404, 'Loan not found.');
            }

            $fine = $db->selectOne(
                'SELECT * FROM loan_fine_status WHERE loan_id = ?',
                [$loanId]
            );

            if ($requireFine) {
                if (! $fine) {
                    abort(404, 'This loan has no fine.');
                }
                if ($fine->is_paid) {
                    abort(409, 'This fine has already been paid.');
                }
            } elseif ($current->returned_at !== null) {
                abort(409, 'This loan has already been returned.');
            }

            // Step 1: put the copy back on the shelf if it is still out.
            $copyReturned = false;
            if ($current->returned_at === null) {
                $db->update('UPDATE loan SET returned_at = NOW() WHERE loan_id = ?', [$loanId]);
                $db->update("UPDATE book_copy SET status = 'available' WHERE copy_id = ?", [$current->copy_id]);
                // A copy is back on the shelf: notify every student waiting for this book, then mark holds ready.
                Notifications::notifyHolders(
                    $db,
                    (int) $current->book_id,
                    'waiting',
                    'Hold ready: a copy of “'.$current->title.'” is back at the library desk.'
                );
                $db->update(
                    "UPDATE hold SET status = 'ready' WHERE book_id = ? AND status = 'waiting'",
                    [$current->book_id]
                );
                $copyReturned = true;
            }

            // Step 2: if the loan is overdue and unpaid, record the payment from the view.
            $fine = $db->selectOne(
                'SELECT * FROM loan_fine_status WHERE loan_id = ?',
                [$loanId]
            );
            $fineAmount = 0;
            $cards = ['replaced_card' => null, 'new_card' => null];
            if ($fine && ! $fine->is_paid) {
                $fineAmount = (int) $fine->fine_amount;
                $db->insert(
                    'INSERT INTO lib_members.fine (loan_id, amount, received_by) VALUES (?, ?, ?)',
                    [$loanId, $fineAmount, $librarianId]
                );

                // Step 3: a 31+ day fine blocked borrowing. Paying the last one reissues the card.
                $stillBlocking = $db->selectOne(
                    'SELECT COUNT(*) AS n FROM loan_fine_status
                     WHERE account_id = ? AND blocks_borrowing = 1',
                    [$fine->account_id]
                )->n;
                if ($fine->blocks_borrowing && $stillBlocking == 0) {
                    $cards = self::reissueCard($db, (int) $fine->account_id);
                }
            }

            // Step 4: record notifications for the returning student.
            if ($fineAmount > 0) {
                if ($copyReturned) {
                    $notice = 'Returned “'.$current->title.'” (copy '.$current->barcode.') and cleared '.$fineAmount.' Tk fine.';
                } else {
                    $notice = 'Cleared '.$fineAmount.' Tk fine for “'.$current->title.'” (copy '.$current->barcode.').';
                }
                Notifications::send($db, (int) $current->account_id, 'fine', $notice);
            } elseif ($copyReturned) {
                Notifications::send(
                    $db,
                    (int) $current->account_id,
                    'loan',
                    'Returned “'.$current->title.'” (copy '.$current->barcode.').'
                );
            }
            if ($cards['new_card'] !== null) {
                Notifications::send(
                    $db,
                    (int) $current->account_id,
                    'card',
                    'Borrowing is unblocked and new library card '.$cards['new_card']->card_no.' was issued. Collect it at the library desk.'
                );
            }

            return [
                'loan' => $db->selectOne('SELECT * FROM loan WHERE loan_id = ?', [$loanId]),
                'fine' => $db->selectOne(
                    'SELECT loan_id, account_id, due_date, returned_at, days_overdue, fine_amount,
                            is_paid, blocks_borrowing
                     FROM loan_fine_status WHERE loan_id = ?',
                    [$loanId]
                ),
                'fine_amount' => $fineAmount,
                'copy_returned' => $copyReturned,
                'replaced_card' => $cards['replaced_card'],
                'new_card' => $cards['new_card'],
            ];
        }, 3);
    }

    /**
     * Replaces a student's active card with a new one on the same DB connection/transaction,
     * so the return, fine payment and card swap commit or roll back together.
     */
    private static function reissueCard(Connection $db, int $accountId): array
    {
        $oldCard = $db->selectOne(
            "SELECT card_no FROM lib_members.library_card
             WHERE account_id = ? AND status = 'active'",
            [$accountId]
        );
        $oldCardNo = null;
        if ($oldCard) {
            $oldCardNo = $oldCard->card_no;
        }

        // Card numbers look like LIB-0005-2: 4-digit member ID, then how many cards they have had.
        $cardsSoFar = $db->selectOne(
            'SELECT COUNT(*) AS n FROM lib_members.library_card WHERE account_id = ?',
            [$accountId]
        )->n;
        $paddedId = str_pad((string) $accountId, 4, '0', STR_PAD_LEFT);
        $newCardNo = 'LIB-'.$paddedId.'-'.($cardsSoFar + 1);

        // The old card must stop being active first: only one active card is allowed.
        $db->update(
            "UPDATE lib_members.library_card SET status = 'replaced'
             WHERE account_id = ? AND status = 'active'",
            [$accountId]
        );
        $db->insert(
            'INSERT INTO lib_members.library_card (card_no, account_id, issued_on, expires_on)
             VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 1 YEAR)',
            [$newCardNo, $accountId]
        );

        $newCard = $db->selectOne(
            'SELECT card_no, issued_on, expires_on
             FROM lib_members.library_card WHERE card_no = ?',
            [$newCardNo]
        );

        return ['replaced_card' => $oldCardNo, 'new_card' => $newCard];
    }
}
