<?php

namespace App\Http\Controllers;

use App\Services\Notifications;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HoldController extends Controller
{
    /**
     * GET /api/holds: students get their own holds, librarians get all.
     * Filters: ?book_id=9, ?status=ready   ("ready" = a copy came back: show a notice)
     */
    public function index(Request $request): JsonResponse
    {
        $me = $request->user();

        $sql = 'SELECT h.hold_id, h.book_id, b.title, h.account_id, a.name, a.student_no, h.status, h.placed_at
                FROM hold AS h
                JOIN book AS b ON b.book_id = h.book_id
                JOIN lib_members.account AS a ON a.account_id = h.account_id
                WHERE 1 = 1';
        $params = [];

        if ($me->role === 'student') {
            $sql .= ' AND h.account_id = ?';
            $params[] = $me->account_id;
        }
        if ($request->filled('book_id')) {
            $sql .= ' AND h.book_id = ?';
            $params[] = $request->query('book_id');
        }
        if ($request->filled('status')) {
            $sql .= ' AND h.status = ?';
            $params[] = $request->query('status');
        }

        $sql .= ' ORDER BY h.placed_at';

        return response()->json(DB::connection('lib_catalog')->select($sql, $params));
    }

    /**
     * POST /api/holds: ask to be told when a copy of this book comes back.
     * Sends: { "book_id": 9 }
     */
    public function store(Request $request): JsonResponse
    {
        $me = $request->user();
        if ($me->role !== 'student') {
            abort(403, 'Only students can place holds.');
        }

        $data = $request->validate([
            'book_id' => ['required', 'integer', 'exists:lib_catalog.book,book_id'],
        ]);

        $db = DB::connection('lib_catalog');

        // A student who has this book out does not need a hold on it.
        $mine = $db->selectOne(
            'SELECT c.barcode FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
             WHERE l.account_id = ? AND c.book_id = ? AND l.returned_at IS NULL',
            [$me->account_id, $data['book_id']]
        );
        if ($mine) {
            abort(409, 'You already have this book (copy '.$mine->barcode.').');
        }

        $onShelf = $db->selectOne(
            "SELECT COUNT(*) AS n FROM book_copy WHERE book_id = ? AND status = 'available'",
            [$data['book_id']]
        )->n;
        if ($onShelf > 0) {
            abort(409, 'A copy is on the shelf: borrow it at the desk.');
        }

        $already = $db->selectOne(
            "SELECT COUNT(*) AS n FROM hold
             WHERE book_id = ? AND account_id = ? AND status IN ('waiting', 'ready')",
            [$data['book_id'], $me->account_id]
        )->n;
        if ($already > 0) {
            abort(409, 'You already have a hold on this book.');
        }

        $book = $db->selectOne('SELECT title FROM book WHERE book_id = ?', [$data['book_id']]);
        $hold = $db->transaction(function () use ($db, $data, $me, $book) {
            $db->insert(
                'INSERT INTO hold (book_id, account_id) VALUES (?, ?)',
                [$data['book_id'], $me->account_id]
            );
            $holdId = $db->getPdo()->lastInsertId();
            Notifications::send(
                $db,
                (int) $me->account_id,
                'hold',
                'Hold waiting: you are in the queue for “'.$book->title.'”. You will be notified when a copy returns.'
            );

            return $db->selectOne('SELECT * FROM hold WHERE hold_id = ?', [$holdId]);
        }, 3);

        return response()->json($hold, 201);
    }

    /**
     * PATCH /api/holds/{id}: a student cancels their own hold.
     * Sends: { "status": "cancelled" }
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'status' => ['required', 'in:cancelled'],
        ]);

        $db = DB::connection('lib_catalog');
        $changed = $db->update(
            "UPDATE hold SET status = 'cancelled'
             WHERE hold_id = ? AND account_id = ? AND status IN ('waiting', 'ready')",
            [$id, $request->user()->account_id]
        );
        if ($changed === 0) {
            abort(404, 'You have no open hold with this number.');
        }

        return response()->json($db->selectOne('SELECT * FROM hold WHERE hold_id = ?', [$id]));
    }
}
