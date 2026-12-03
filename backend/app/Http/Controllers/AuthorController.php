<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuthorController extends Controller
{
    /**
     * GET /api/authors
     */
    public function index(): JsonResponse
    {
        return response()->json(DB::connection('lib_catalog')->select(
            'SELECT author_id, name FROM author ORDER BY name'
        ));
    }

    /**
     * POST /api/authors   Sends: { "name": "Humayun Ahmed" }
     */
    public function store(Request $request): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can add authors.');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
        ]);

        $db = DB::connection('lib_catalog');
        $id = $db->table('author')->insertGetId(['name' => $data['name']]);
        return response()->json(['author_id' => $id, 'name' => $data['name']], 201);
    }

    /**
     * PATCH /api/authors/{id}   Sends: { "name": "..." }
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can rename authors.');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
        ]);

        $db = DB::connection('lib_catalog');
        if (! $db->selectOne('SELECT author_id FROM author WHERE author_id = ?', [$id])) {
            abort(404, 'Author not found.');
        }

        $db->update('UPDATE author SET name = ? WHERE author_id = ?', [$data['name'], $id]);

        return response()->json(['author_id' => $id, 'name' => $data['name']]);
    }
}
