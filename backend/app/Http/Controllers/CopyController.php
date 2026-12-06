<?php

namespace App\Http\Controllers;

use App\Services\Notifications;
use Illuminate\Database\Connection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CopyController extends Controller
{
    /**
     * POST /api/books/{id}/copies: add a physical copy of a book.
     * Sends: { "barcode": "C0050", "shelf_mark": "FA-02" }
     */
    public function store(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can add copies.');

        $db = DB::connection('lib_catalog');
        // Changing the shelf and notifying its waiting readers are one operation.
        $copy = $db->transaction(function () use ($db, $request, $id) {
            $book = $db->selectOne('SELECT book_id, title FROM book WHERE book_id = ? FOR UPDATE', [$id]);
            if (! $book) {
                abort(404, 'Book not found.');
            }

            $data = $request->validate([
                'barcode' => ['required', 'string', 'max:30', 'unique:lib_catalog.book_copy,barcode'],
                'shelf_mark' => ['nullable', 'string', 'max:30'],
            ]);
            $data['book_id'] = $id;
            $copyId = $db->table('book_copy')->insertGetId($data);
            $this->updateHolds($db, $id, $book->title);
            return $db->selectOne('SELECT * FROM book_copy WHERE copy_id = ?', [$copyId]);
        }, 3);

        return response()->json($copy, 201);
    }

    /**
     * PATCH /api/copies/{id}: move a copy, withdraw it, or put a withdrawn copy back.
     * Sends: { "status": "withdrawn" } and/or { "shelf_mark": "FA-03" }
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can change copies.');

        $db = DB::connection('lib_catalog');
        $copy = $db->transaction(function () use ($db, $request, $id) {
            $copy = $db->selectOne(
                'SELECT c.book_id, c.status, b.title FROM book_copy AS c JOIN book AS b ON b.book_id = c.book_id
                 WHERE c.copy_id = ? FOR UPDATE',
                [$id]
            );
            if (! $copy) {
                abort(404, 'Copy not found.');
            }

            $data = $request->validate([
                'status' => ['sometimes', 'in:available,withdrawn'],
                'shelf_mark' => ['sometimes', 'nullable', 'string', 'max:30'],
            ]);

            if (isset($data['status']) && $copy->status === 'on_loan') {
                abort(409, 'This copy is on loan. It has to be returned first.');
            }

            if ($data) {
                $db->table('book_copy')->where('copy_id', $id)->update($data);
            }
            if (isset($data['status'])) {
                $this->updateHolds($db, (int) $copy->book_id, $copy->title);
            }
            return $db->selectOne('SELECT * FROM book_copy WHERE copy_id = ?', [$id]);
        }, 3);

        return response()->json($copy);
    }

    // Holds follow the shelf: with a copy of the book on the shelf, waiting holds become ready;
    // with none, ready holds go back to waiting. Each affected student receives a notification.
    private function updateHolds(Connection $db, int $bookId, string $bookTitle): void
    {
        $onShelf = $db->selectOne(
            "SELECT COUNT(*) AS n FROM book_copy WHERE book_id = ? AND status = 'available'",
            [$bookId]
        )->n;
        if ($onShelf > 0) {
            Notifications::notifyHolders(
                $db,
                $bookId,
                'waiting',
                'Hold ready: a copy of “'.$bookTitle.'” is now available at the library desk.'
            );
            $db->update("UPDATE hold SET status = 'ready' WHERE book_id = ? AND status = 'waiting'", [$bookId]);
        } else {
            Notifications::notifyHolders(
                $db,
                $bookId,
                'ready',
                'Hold back to waiting: no copy of “'.$bookTitle.'” is currently on the shelf.'
            );
            $db->update("UPDATE hold SET status = 'waiting' WHERE book_id = ? AND status = 'ready'", [$bookId]);
        }
    }
}
