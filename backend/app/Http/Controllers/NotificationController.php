<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends Controller
{
    /**
     * GET /api/notifications: the signed-in user's notifications, newest first.
     * Optional filter: ?unread=1 (only unread messages).
     */
    public function index(Request $request): JsonResponse
    {
        $me = $request->user();
        $sql = 'SELECT notification_id, category, message, is_read, created_at
                FROM notification
                WHERE account_id = ?';
        $params = [$me->account_id];

        if ($request->query('unread') === '1') {
            $sql .= ' AND is_read = 0';
        }
        $sql .= ' ORDER BY created_at DESC, notification_id DESC LIMIT 50';

        return response()->json(DB::connection('lib_members')->select($sql, $params));
    }

    /**
     * PATCH /api/notifications/{id}/read: mark one of my notifications as read.
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $me = $request->user();
        $db = DB::connection('lib_members');

        $row = $db->selectOne(
            'SELECT notification_id FROM notification WHERE notification_id = ? AND account_id = ?',
            [$id, $me->account_id]
        );
        if (! $row) {
            abort(404, 'Notification not found.');
        }

        $db->update(
            'UPDATE notification SET is_read = 1 WHERE notification_id = ? AND account_id = ?',
            [$id, $me->account_id]
        );

        return response()->json($db->selectOne(
            'SELECT notification_id, category, message, is_read, created_at
             FROM notification WHERE notification_id = ?',
            [$id]
        ));
    }

    /**
     * PATCH /api/notifications/read-all: mark all of my unread notifications as read.
     */
    public function markAllRead(Request $request): JsonResponse
    {
        $changed = DB::connection('lib_members')->update(
            'UPDATE notification SET is_read = 1 WHERE account_id = ? AND is_read = 0',
            [$request->user()->account_id]
        );

        return response()->json(['marked_read' => $changed]);
    }
}
