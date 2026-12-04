<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GenreController extends Controller
{
    /**
     * GET /api/genres
     */
    public function index(): JsonResponse
    {
        return response()->json(DB::connection('lib_catalog')->select(
            'SELECT genre_id, name FROM genre ORDER BY name'
        ));
    }

    /**
     * POST /api/genres   Sends: { "name": "Poetry" }
     */
    public function store(Request $request): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can add genres.');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', 'unique:lib_catalog.genre,name'],
        ]);

        $db = DB::connection('lib_catalog');
        $id = $db->table('genre')->insertGetId(['name' => $data['name']]);
        return response()->json(['genre_id' => $id, 'name' => $data['name']], 201);
    }

    /**
     * PATCH /api/genres/{id}   Sends: { "name": "..." }
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can rename genres.');
        }

        $data = $request->validate([
            'name' => [
                'required', 'string', 'max:60',
                Rule::unique('lib_catalog.genre', 'name')->ignore($id, 'genre_id'),
            ],
        ]);

        $db = DB::connection('lib_catalog');
        if (! $db->selectOne('SELECT genre_id FROM genre WHERE genre_id = ?', [$id])) {
            abort(404, 'Genre not found.');
        }

        $db->update('UPDATE genre SET name = ? WHERE genre_id = ?', [$data['name'], $id]);

        return response()->json(['genre_id' => $id, 'name' => $data['name']]);
    }
}
