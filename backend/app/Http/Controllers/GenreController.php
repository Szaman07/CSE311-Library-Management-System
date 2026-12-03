<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GenreController extends Controller
{
    // Each genre is one section of the catalogue page, shown in the order of position.

    /**
     * GET /api/genres: the sections, in the order the catalogue shows them.
     */
    public function index(): JsonResponse
    {
        return response()->json(DB::connection('lib_catalog')->select(
            'SELECT genre_id, name, position FROM genre ORDER BY position, name'
        ));
    }

    /**
     * POST /api/genres   Sends: { "name": "Poetry" }   A new section goes last.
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
        $last = $db->selectOne('SELECT MAX(position) AS p FROM genre')->p ?? 0;
        $id = $db->table('genre')->insertGetId(['name' => $data['name'], 'position' => $last + 1]);

        return response()->json(['genre_id' => $id, 'name' => $data['name'], 'position' => $last + 1], 201);
    }

    /**
     * PATCH /api/genres/{id}   Sends: { "name": "..." } to rename the section,
     * and/or { "move": "up" } or { "move": "down" } to swap it with its neighbour.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can change sections.');
        }

        $data = $request->validate([
            'name' => [
                'sometimes', 'string', 'max:60',
                Rule::unique('lib_catalog.genre', 'name')->ignore($id, 'genre_id'),
            ],
            'move' => ['sometimes', 'in:up,down'],
        ]);

        $db = DB::connection('lib_catalog');
        $genre = $db->selectOne('SELECT genre_id, position FROM genre WHERE genre_id = ?', [$id]);
        if (! $genre) {
            abort(404, 'Section not found.');
        }

        if (isset($data['name'])) {
            $db->update('UPDATE genre SET name = ? WHERE genre_id = ?', [$data['name'], $id]);
        }

        // Moving up swaps places with the section just above it; down, with the one just below.
        if (isset($data['move'])) {
            if ($data['move'] === 'up') {
                $other = $db->selectOne(
                    'SELECT genre_id, position FROM genre WHERE position < ? ORDER BY position DESC LIMIT 1',
                    [$genre->position]
                );
            } else {
                $other = $db->selectOne(
                    'SELECT genre_id, position FROM genre WHERE position > ? ORDER BY position LIMIT 1',
                    [$genre->position]
                );
            }

            // The first section cannot go up and the last cannot go down: nothing changes then.
            if ($other) {
                $db->transaction(function () use ($db, $genre, $other) {
                    $db->update('UPDATE genre SET position = ? WHERE genre_id = ?', [$other->position, $genre->genre_id]);
                    $db->update('UPDATE genre SET position = ? WHERE genre_id = ?', [$genre->position, $other->genre_id]);
                });
            }
        }

        return response()->json($db->selectOne('SELECT genre_id, name, position FROM genre WHERE genre_id = ?', [$id]));
    }
}
