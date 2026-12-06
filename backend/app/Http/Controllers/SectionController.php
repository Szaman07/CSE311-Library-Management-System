<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

// The library's sections: where a book stands (Novels, Poetry, Manga & Graphic Novels ...).
// The catalogue page shows one shelf per section, in the order of position.
class SectionController extends Controller
{
    /**
     * GET /api/sections: the sections, in the order the catalogue shows them.
     */
    public function index(): JsonResponse
    {
        return response()->json(DB::connection('lib_catalog')->select(
            'SELECT section_id, name, position FROM section ORDER BY position, name'
        ));
    }

    /**
     * POST /api/sections   Sends: { "name": "Travel" }   A new section goes last.
     */
    public function store(Request $request): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can add sections.');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', 'unique:lib_catalog.section,name'],
        ]);

        $db = DB::connection('lib_catalog');
        $row = $db->selectOne('SELECT MAX(position) AS p FROM section');
        $last = 0;
        if ($row && $row->p !== null) {
            $last = (int) $row->p;
        }
        $id = $db->table('section')->insertGetId(['name' => $data['name'], 'position' => $last + 1]);

        return response()->json(['section_id' => $id, 'name' => $data['name'], 'position' => $last + 1], 201);
    }

    /**
     * PATCH /api/sections/{id}   Sends: { "name": "..." } to rename the section,
     * and/or { "move": "up" } or { "move": "down" } to swap it with its neighbour.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can change sections.');

        $data = $request->validate([
            'name' => [
                'sometimes', 'string', 'max:60',
                Rule::unique('lib_catalog.section', 'name')->ignore($id, 'section_id'),
            ],
            'move' => ['sometimes', 'in:up,down'],
        ]);

        $db = DB::connection('lib_catalog');
        $section = $db->selectOne('SELECT section_id, position FROM section WHERE section_id = ?', [$id]);
        if (! $section) {
            abort(404, 'Section not found.');
        }

        if (isset($data['name'])) {
            $db->update('UPDATE section SET name = ? WHERE section_id = ?', [$data['name'], $id]);
        }

        // Moving up swaps places with the section just above it; down, with the one just below.
        if (isset($data['move'])) {
            if ($data['move'] === 'up') {
                $other = $db->selectOne(
                    'SELECT section_id, position FROM section WHERE position < ? ORDER BY position DESC LIMIT 1',
                    [$section->position]
                );
            } else {
                $other = $db->selectOne(
                    'SELECT section_id, position FROM section WHERE position > ? ORDER BY position LIMIT 1',
                    [$section->position]
                );
            }

            // The first section cannot go up and the last cannot go down: nothing changes then.
            if ($other) {
                $db->transaction(function () use ($db, $section, $other) {
                    $db->update('UPDATE section SET position = ? WHERE section_id = ?', [$other->position, $section->section_id]);
                    $db->update('UPDATE section SET position = ? WHERE section_id = ?', [$section->position, $other->section_id]);
                });
            }
        }

        return response()->json($db->selectOne('SELECT section_id, name, position FROM section WHERE section_id = ?', [$id]));
    }
}
