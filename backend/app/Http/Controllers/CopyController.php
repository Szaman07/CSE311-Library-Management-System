<?php

namespace App\Http\Controllers;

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
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can add copies.');
        }

        $db = DB::connection('lib_catalog');
        if (! $db->selectOne('SELECT book_id FROM book WHERE book_id = ?', [$id])) {
            abort(404, 'Book not found.');
        }

        $data = $request->validate([
            'barcode' => ['required', 'string', 'max:30', 'unique:lib_catalog.book_copy,barcode'],
            'shelf_mark' => ['nullable', 'string', 'max:30'],
        ]);

        $db->insert(
            'INSERT INTO book_copy (book_id, barcode, shelf_mark) VALUES (?, ?, ?)',
            [$id, $data['barcode'], $data['shelf_mark'] ?? null]
        );

        $copyId = $db->getPdo()->lastInsertId();
        $this->updateHolds($db, $id);   // a new copy is on the shelf

        return response()->json(
            $db->selectOne('SELECT * FROM book_copy WHERE copy_id = ?', [$copyId]),
            201
        );
    }

    /**
     * PATCH /api/copies/{id}: move a copy, withdraw it, or put a withdrawn copy back.
     * Sends: { "status": "withdrawn" } and/or { "shelf_mark": "FA-03" }
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can change copies.');
        }

        $db = DB::connection('lib_catalog');
        $copy = $db->selectOne('SELECT * FROM book_copy WHERE copy_id = ?', [$id]);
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

        // $data only holds status and shelf_mark, so the column names are safe to use.
        foreach ($data as $column => $value) {
            $db->update("UPDATE book_copy SET $column = ? WHERE copy_id = ?", [$value, $id]);
        }
        if (isset($data['status'])) {
            $this->updateHolds($db, $copy->book_id);   // a copy left the shelf or came back
        }

        return response()->json(
            $db->selectOne('SELECT * FROM book_copy WHERE copy_id = ?', [$id])
        );
    }

    // Holds follow the shelf: with a copy of the book on the shelf, waiting holds become ready;
    // with none, ready holds go back to waiting.
    private function updateHolds(Connection $db, int $bookId): void
    {
        $onShelf = $db->selectOne(
            "SELECT COUNT(*) AS n FROM book_copy WHERE book_id = ? AND status = 'available'",
            [$bookId]
        )->n;
        if ($onShelf > 0) {
            $db->update("UPDATE hold SET status = 'ready' WHERE book_id = ? AND status = 'waiting'", [$bookId]);
        } else {
            $db->update("UPDATE hold SET status = 'waiting' WHERE book_id = ? AND status = 'ready'", [$bookId]);
        }
    }
}
