<?php

namespace App\Http\Controllers;

use App\Services\LibraryCards;
use App\Services\Notifications;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// A student asks for a new library card by filling in a form (lost, damaged, stolen ...).
// Every librarian sees the request until one of them reissues the card or rejects the request.
// Either way the student comes to the library desk: to collect the new card, or to talk it over.
class CardRequestController extends Controller
{
    /**
     * GET /api/card-requests: students get their own requests, librarians get everyone's.
     * Filter: ?status=pending (or reissued, rejected). Newest first.
     */
    public function index(Request $request): JsonResponse
    {
        $me = $request->user();

        $sql = "SELECT r.request_id, r.account_id, a.name, a.student_no, r.reason, r.details, r.status,
                       r.requested_at, r.handled_at, r.librarian_note, r.new_card_no,
                       l.name AS handled_by_name,
                       (SELECT c.card_no FROM library_card AS c
                         WHERE c.account_id = r.account_id AND c.status = 'active') AS current_card
                FROM card_request AS r
                JOIN account AS a ON a.account_id = r.account_id
                LEFT JOIN account AS l ON l.account_id = r.handled_by
                WHERE 1 = 1";
        $params = [];

        if ($me->role === 'student') {
            $sql .= ' AND r.account_id = ?';
            $params[] = $me->account_id;
        }
        if ($request->filled('status')) {
            $sql .= ' AND r.status = ?';
            $params[] = $request->query('status');
        }
        $sql .= ' ORDER BY r.requested_at DESC, r.request_id DESC';

        return response()->json(DB::connection('lib_members')->select($sql, $params));
    }

    /**
     * POST /api/card-requests: a student fills in the form.
     * Sends: { "reason": "lost", "details": "I lost it on the bus." }
     */
    public function store(Request $request): JsonResponse
    {
        $me = $request->user();
        if ($me->role !== 'student') {
            abort(403, 'Only students ask for library cards.');
        }

        $data = $request->validate([
            'reason' => ['required', 'in:lost,damaged,stolen,expired,other'],
            'details' => ['nullable', 'string', 'max:500'],
        ]);

        $db = DB::connection('lib_members');

        // One open request at a time.
        $open = $db->selectOne(
            "SELECT request_id FROM card_request WHERE account_id = ? AND status = 'pending'",
            [$me->account_id]
        );
        if ($open) {
            abort(409, 'You already have a card request waiting for a librarian.');
        }

        $db->insert(
            'INSERT INTO card_request (account_id, reason, details) VALUES (?, ?, ?)',
            [$me->account_id, $data['reason'], $data['details'] ?? null]
        );
        $id = $db->getPdo()->lastInsertId();

        return response()->json($db->selectOne('SELECT * FROM card_request WHERE request_id = ?', [$id]), 201);
    }

    /**
     * PATCH /api/card-requests/{id}: a librarian decides.
     * Sends: { "decision": "reissue" } or { "decision": "reject", "note": "Come to the desk with your NSU ID." }
     * Reissuing gives the student a new card at once (their old card becomes 'replaced').
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $me = $request->user();
        $this->requireLibrarian($request, 'Only librarians decide card requests.');

        $data = $request->validate([
            'decision' => ['required', 'in:reissue,reject'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $db = DB::connection('lib_members');

        $db->transaction(function () use ($db, $data, $id, $me) {
            $cardRequest = $db->selectOne('SELECT * FROM card_request WHERE request_id = ? FOR UPDATE', [$id]);
            if (! $cardRequest) {
                abort(404, 'Card request not found.');
            }
            // Another librarian may have decided it a moment ago.
            if ($cardRequest->status !== 'pending') {
                abort(409, 'This request was already '.$cardRequest->status.'.');
            }

            $newCardNo = null;
            $status = 'rejected';
            if ($data['decision'] === 'reissue') {
                $newCardNo = LibraryCards::issue($cardRequest->account_id)->card_no;
                $status = 'reissued';
            }

            $db->update(
                'UPDATE card_request
                 SET status = ?, handled_by = ?, handled_at = NOW(), librarian_note = ?, new_card_no = ?
                 WHERE request_id = ?',
                [$status, $me->account_id, $data['note'] ?? null, $newCardNo, $id]
            );

            $noteText = '';
            if (! empty($data['note'])) {
                $noteText = ' Note: '.$data['note'];
            }
            if ($status === 'reissued') {
                $notice = 'Your card request was approved. New card '.$newCardNo.' is ready at the library desk.'.$noteText;
            } else {
                $notice = 'Your card request was not approved. Please visit the library desk.'.$noteText;
            }
            Notifications::send($db, (int) $cardRequest->account_id, 'card', $notice);
        });

        return response()->json($db->selectOne('SELECT * FROM card_request WHERE request_id = ?', [$id]));
    }
}
