<?php

namespace App\Http\Controllers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;

class BookController extends Controller
{
    /**
     * GET /api/books: every book with its authors, genre, section and copy counts.
     * Filters: ?q=tagore (title, Banglish title, ISBN or author), ?genre=7, ?section=2
     */
    public function index(Request $request): JsonResponse
    {
        $sql = "SELECT
                  b.book_id,
                  b.title,
                  b.title_banglish,
                  b.published_year,
                  b.genre_id,
                  g.name AS genre,
                  b.section_id,
                  s.name AS section,
                  (SELECT GROUP_CONCAT(a.name ORDER BY a.name SEPARATOR ', ')
                     FROM book_author AS ba
                     JOIN author AS a ON a.author_id = ba.author_id
                    WHERE ba.book_id = b.book_id)                      AS authors,
                  (SELECT COUNT(*) FROM book_copy AS c
                    WHERE c.book_id = b.book_id AND c.status <> 'withdrawn') AS total_copies,
                  (SELECT COUNT(*) FROM book_copy AS c
                    WHERE c.book_id = b.book_id AND c.status = 'available')  AS available_copies,
                  -- Barcodes of the copies on the shelf, so the desk knows which copy to issue.
                  (SELECT GROUP_CONCAT(c.barcode ORDER BY c.barcode SEPARATOR ', ')
                     FROM book_copy AS c
                    WHERE c.book_id = b.book_id AND c.status = 'available')  AS shelf_barcodes
                FROM book AS b
                LEFT JOIN genre AS g ON g.genre_id = b.genre_id
                LEFT JOIN section AS s ON s.section_id = b.section_id
                WHERE 1 = 1";
        $params = [];

        if ($request->filled('q')) {
            $q = $request->query('q');
            $sql .= " AND (b.title LIKE CONCAT('%', ?, '%')
                        OR b.title_banglish LIKE CONCAT('%', ?, '%')
                        OR b.isbn = ?
                        OR EXISTS (SELECT 1 FROM book_author AS ba
                                   JOIN author AS a ON a.author_id = ba.author_id
                                   WHERE ba.book_id = b.book_id
                                     AND a.name LIKE CONCAT('%', ?, '%')))";
            array_push($params, $q, $q, $q, $q);
        }
        if ($request->filled('genre')) {
            $sql .= ' AND b.genre_id = ?';
            $params[] = $request->query('genre');
        }
        if ($request->filled('section')) {
            $sql .= ' AND b.section_id = ?';
            $params[] = $request->query('section');
        }

        $sql .= ' ORDER BY b.title';

        return response()->json(DB::connection('lib_catalog')->select($sql, $params));
    }

    /**
     * GET /api/books/{id}: one book with authors, copies, expected return date and holds.
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $book = $this->findBook($id);

        // A student also sees the copy of this book they have out (null if none).
        $book->your_loan = null;
        if ($request->user()->role === 'student') {
            $book->your_loan = DB::connection('lib_catalog')->selectOne(
                'SELECT c.barcode, l.due_date FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
                 WHERE l.account_id = ? AND c.book_id = ? AND l.returned_at IS NULL',
                [$request->user()->account_id, $id]
            );
        }

        return response()->json($book);
    }

    /**
     * POST /api/books: add a book and its authors.
     */
    public function store(Request $request): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can add books.');
        }

        $data = $request->validate([
            'isbn' => ['required', 'string', 'max:13', 'unique:lib_catalog.book,isbn'],
            'title' => ['required', 'string', 'max:255'],
            'title_banglish' => ['nullable', 'string', 'max:255'],
            'publisher' => ['nullable', 'string', 'max:150'],
            'published_year' => ['nullable', 'integer'],
            'genre_id' => ['nullable', 'integer', 'exists:lib_catalog.genre,genre_id'],
            'section_id' => ['nullable', 'integer', 'exists:lib_catalog.section,section_id'],
            'description' => ['nullable', 'string'],
            'author_ids' => ['array'],
            'author_ids.*' => ['integer', 'distinct', 'exists:lib_catalog.author,author_id'],
        ]);

        $db = DB::connection('lib_catalog');

        $bookId = $db->transaction(function () use ($db, $data) {
            $db->insert(
                'INSERT INTO book (isbn, title, title_banglish, publisher, published_year,
                                   genre_id, section_id, description)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $data['isbn'],
                    $data['title'],
                    $data['title_banglish'] ?? null,
                    $data['publisher'] ?? null,
                    $data['published_year'] ?? null,
                    $data['genre_id'] ?? null,
                    $data['section_id'] ?? null,
                    $data['description'] ?? null,
                ]
            );
            $bookId = $db->getPdo()->lastInsertId();

            foreach ($data['author_ids'] ?? [] as $authorId) {
                $db->insert(
                    'INSERT INTO book_author (book_id, author_id) VALUES (?, ?)',
                    [$bookId, $authorId]
                );
            }

            return (int) $bookId;
        });

        return response()->json($this->findBook($bookId), 201);
    }

    /**
     * PATCH /api/books/{id}: change any of the book's details. Only the fields sent change.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can edit books.');
        }
        $this->findBook($id);   // answers 404 if the book does not exist

        $data = $request->validate([
            'isbn' => [
                'sometimes', 'string', 'max:13',
                Rule::unique('lib_catalog.book', 'isbn')->ignore($id, 'book_id'),
            ],
            'title' => ['sometimes', 'string', 'max:255'],
            'title_banglish' => ['sometimes', 'nullable', 'string', 'max:255'],
            'publisher' => ['sometimes', 'nullable', 'string', 'max:150'],
            'published_year' => ['sometimes', 'nullable', 'integer'],
            'genre_id' => [
                'sometimes', 'nullable', 'integer', 'exists:lib_catalog.genre,genre_id',
            ],
            'section_id' => [
                'sometimes', 'nullable', 'integer', 'exists:lib_catalog.section,section_id',
            ],
            'description' => ['sometimes', 'nullable', 'string'],
            'author_ids' => ['sometimes', 'array'],
            'author_ids.*' => ['integer', 'distinct', 'exists:lib_catalog.author,author_id'],
        ]);

        $db = DB::connection('lib_catalog');

        $db->transaction(function () use ($db, $data, $id) {
            // $data only holds the fields listed above, so the column names are safe to use.
            foreach ($data as $column => $value) {
                if ($column !== 'author_ids') {
                    $db->update("UPDATE book SET $column = ? WHERE book_id = ?", [$value, $id]);
                }
            }

            // Sending author_ids replaces the whole list of authors.
            if (isset($data['author_ids'])) {
                $db->delete('DELETE FROM book_author WHERE book_id = ?', [$id]);
                foreach ($data['author_ids'] as $authorId) {
                    $db->insert(
                        'INSERT INTO book_author (book_id, author_id) VALUES (?, ?)',
                        [$id, $authorId]
                    );
                }
            }
        });

        return response()->json($this->findBook($id));
    }

    /**
     * POST /api/books/{id}/cover: a librarian uploads the book's cover picture (a JPEG, at most 4 MB).
     * It is saved as backend/public/covers/<book_id>.jpg, where the pages look for covers.
     */
    public function uploadCover(Request $request, int $id): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can change covers.');
        }
        $this->findBook($id);   // answers 404 if the book does not exist

        $request->validate([
            'cover' => ['required', 'file', 'mimes:jpg,jpeg', 'max:4096'],
        ], [
            'cover.mimes' => 'The cover must be a JPEG picture (.jpg).',
        ]);

        $folder = public_path('covers');
        if (! is_dir($folder)) {
            mkdir($folder);
        }
        $request->file('cover')->move($folder, $id.'.jpg');

        return response()->json(['book_id' => $id, 'cover' => url('covers/'.$id.'.jpg')]);
    }

    /**
     * DELETE /api/books/{id}: only for a book that was never lent.
     */
    public function destroy(Request $request, int $id): Response
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can delete books.');
        }
        $this->findBook($id);

        $db = DB::connection('lib_catalog');
        $timesLent = $db->selectOne(
            'SELECT COUNT(*) AS n
             FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
             WHERE c.book_id = ?',
            [$id]
        )->n;
        if ($timesLent > 0) {
            abort(409, 'This book has been lent before, so it is kept. Withdraw its copies.');
        }

        // Copies first, then the book. Its book_author rows and holds go automatically.
        $db->transaction(function () use ($db, $id) {
            $db->delete('DELETE FROM book_copy WHERE book_id = ?', [$id]);
            $db->delete('DELETE FROM book WHERE book_id = ?', [$id]);
        });

        return response()->noContent();
    }

    /**
     * GET /api/isbn/{isbn}: look a book up on Open Library to fill the "add book" form.
     * Saves nothing.
     */
    public function lookupIsbn(Request $request, string $isbn): JsonResponse
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, 'Only librarians can add books.');
        }

        try {
            $response = Http::timeout(10)->get('https://openlibrary.org/api/books', [
                'bibkeys' => 'ISBN:'.$isbn,
                'format' => 'json',
                'jscmd' => 'data',
            ]);
        } catch (ConnectionException) {
            abort(503, 'Open Library is unavailable. Enter the book details manually.');
        }

        if (! $response->successful()) {
            abort(503, 'Open Library is unavailable. Enter the book details manually.');
        }
        $found = $response->json('ISBN:'.$isbn);
        if (! $found) {
            abort(404, 'Open Library has no book with this ISBN.');
        }

        // publish_date can be "2012" or "September 21, 1937": the year is its last 4 characters.
        $lastFour = substr($found['publish_date'] ?? '', -4);
        $year = null;
        if (ctype_digit($lastFour)) {
            $year = (int) $lastFour;
        }

        // Open Library has no description: the librarian types a one-line summary.
        return response()->json([
            'isbn' => $isbn,
            'title' => $found['title'] ?? null,
            'authors' => array_column($found['authors'] ?? [], 'name'),
            'publisher' => $found['publishers'][0]['name'] ?? null,
            'published_year' => $year,
            'subjects' => array_slice(array_column($found['subjects'] ?? [], 'name'), 0, 5),
            'cover' => $found['cover']['medium'] ?? null,
        ]);
    }

    /**
     * One book with everything the book page needs. Answers 404 if it does not exist.
     */
    private function findBook(int $id): object
    {
        $db = DB::connection('lib_catalog');

        $book = $db->selectOne(
            'SELECT b.*, g.name AS genre, s.name AS section
             FROM book AS b
             LEFT JOIN genre AS g ON g.genre_id = b.genre_id
             LEFT JOIN section AS s ON s.section_id = b.section_id
             WHERE b.book_id = ?',
            [$id]
        );
        if (! $book) {
            abort(404, 'Book not found.');
        }

        $book->authors = $db->select(
            'SELECT a.author_id, a.name
             FROM book_author AS ba JOIN author AS a ON a.author_id = ba.author_id
             WHERE ba.book_id = ? ORDER BY a.name',
            [$id]
        );
        $book->copies = $db->select(
            'SELECT copy_id, barcode, shelf_mark, status
             FROM book_copy WHERE book_id = ? ORDER BY copy_id',
            [$id]
        );
        // The earliest due date of the copies that are out (null if none are out).
        $book->expected_back = $db->selectOne(
            'SELECT MIN(l.due_date) AS d
             FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
             WHERE c.book_id = ? AND l.returned_at IS NULL',
            [$id]
        )->d;
        $book->holds = $db->selectOne(
            "SELECT COUNT(*) AS n FROM hold WHERE book_id = ? AND status IN ('waiting', 'ready')",
            [$id]
        )->n;

        return $book;
    }
}
