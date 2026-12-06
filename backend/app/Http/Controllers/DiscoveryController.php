<?php

namespace App\Http\Controllers;

use App\Services\Ollama;
use App\Services\SearchIndex;
use App\Services\Trigrams;
use App\Services\Vectors;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Smart Discovery: search by meaning, spelling-tolerant search, read-alikes,
// recommendations and genre suggestions. Everything reads lib_discovery, which
// SearchIndex keeps up to date (status and search index new and changed books first). Distances between meanings are worked
// out in PHP (app/Services/Vectors.php), because MariaDB 10.4 has no VECTOR type.
class DiscoveryController extends Controller
{
    // Standard Reciprocal Rank Fusion constant: smooths rank differences across lists.
    private const RANK_SMOOTHING = 60;
    /**
     * GET /api/discovery/status: is the index there, and is the model running?
     * The catalogue page asks this first and hides Smart Discovery if it fails.
     */
    public function status(): JsonResponse
    {
        // Books added or edited since the last visit are indexed now.
        SearchIndex::catchUp();

        $indexed = DB::connection('lib_discovery')->selectOne('SELECT COUNT(*) AS n FROM book_index')->n;

        return response()->json([
            'indexed_books' => $indexed,
            'meaning_online' => Ollama::meaningOf('ping') !== null,
        ]);
    }

    /**
     * GET /api/search?q=dostovsky&mode=smart (default) or &mode=meaning
     *
     * meaning: the books whose meaning is nearest to the search words.
     * smart:   three lists merged into one: keyword, spelling (trigrams) and meaning.
     */
    public function search(Request $request): JsonResponse
    {
        $data = $request->validate([
            'q' => ['required', 'string', 'max:200'],
            'mode' => ['sometimes', 'in:smart,meaning'],
        ]);
        $q = $data['q'];
        $mode = $data['mode'] ?? 'smart';

        // New and changed books first, so they can be found.
        SearchIndex::catchUp();

        // Turn the search words into numbers (waits 5 seconds at most).
        $meaning = Ollama::meaningOf($q);

        if ($mode === 'meaning') {
            if ($meaning === null) {
                abort(503, 'Search by meaning is offline because Ollama is not running.');
            }

            return response()->json([
                'mode' => 'meaning',
                'meaning_online' => true,
                'results' => $this->nearestBooks($meaning, 10),
            ]);
        }

        // Smart search. Each list is ordered best first.
        $lists = [$this->keywordList($q), $this->spellingList($q)];
        if ($meaning !== null) {
            $lists[] = $this->closeInMeaning($meaning);
        }

        // Merge the lists: a book earns 1 / (60 + rank) from every list it is in,
        // so a book near the top of two lists beats a book at the top of one.
        $scores = [];
        foreach ($lists as $list) {
            foreach ($list as $place => $bookId) {
                $rank = $place + 1;   // turn 0-based index into 1st, 2nd, 3rd...
                if (! isset($scores[$bookId])) {
                    $scores[$bookId] = 0.0;
                }
                $scores[$bookId] += 1 / (self::RANK_SMOOTHING + $rank);
            }
        }

        // An exact title or ISBN match always comes first.
        $exact = DB::connection('lib_catalog')->select(
            'SELECT book_id FROM book WHERE title = ? OR title_banglish = ? OR isbn = ?',
            [$q, $q, $q]
        );
        foreach ($exact as $book) {
            if (! isset($scores[$book->book_id])) {
                $scores[$book->book_id] = 0.0;
            }
            $scores[$book->book_id] += 1.0;
        }

        arsort($scores);   // highest score first

        $results = [];
        foreach ($scores as $bookId => $score) {
            $results[] = ['book_id' => $bookId, 'score' => round($score, 4)];
        }

        return response()->json([
            'mode' => 'smart',
            'meaning_online' => $meaning !== null,
            'results' => $results,
        ]);
    }

    /**
     * GET /api/books/{id}/similar: the 8 books nearest in meaning to this one.
     */
    public function similar(int $id): JsonResponse
    {
        $all = Vectors::ofBooks();
        if (! isset($all[$id])) {
            abort(404, 'This book is not in the search index yet.');
        }

        $meaning = $all[$id];
        unset($all[$id]);   // a book is not "similar" to itself

        $rows = Vectors::nearest($meaning, $all, 8);

        return response()->json($rows);
    }

    /**
     * GET /api/recommendations (students): 10 books with a copy on the shelf,
     * near in meaning to what the student has borrowed, and not borrowed before.
     */
    public function recommendations(Request $request): JsonResponse
    {
        $me = $request->user();
        if ($me->role !== 'student') {
            abort(403, 'Recommendations are for students.');
        }

        // The books this student has ever borrowed.
        $borrowed = DB::connection('lib_catalog')->select(
            'SELECT DISTINCT c.book_id
             FROM loan AS l JOIN book_copy AS c ON c.copy_id = l.copy_id
             WHERE l.account_id = ?',
            [$me->account_id]
        );
        $borrowedIds = array_column($borrowed, 'book_id');

        $borrowedMeanings = Vectors::ofBooks($borrowedIds);
        // Without an indexed loan to learn from, suggest popular books the student has not borrowed.
        if (! $borrowedMeanings) {
            $popular = DB::connection('lib_catalog')->select(
                "SELECT b.book_id, b.title, COUNT(l.loan_id) AS times_borrowed
                 FROM book AS b
                 JOIN book_copy AS c ON c.book_id = b.book_id
                 LEFT JOIN loan AS l ON l.copy_id = c.copy_id
                 WHERE EXISTS (SELECT 1 FROM book_copy AS s
                               WHERE s.book_id = b.book_id AND s.status = 'available')
                   AND NOT EXISTS (SELECT 1 FROM loan AS past
                                   JOIN book_copy AS pc ON pc.copy_id = past.copy_id
                                   WHERE past.account_id = ? AND pc.book_id = b.book_id)
                 GROUP BY b.book_id, b.title
                 ORDER BY times_borrowed DESC, b.title
                 LIMIT 10",
                [$me->account_id]
            );

            return response()->json(['based_on' => 'popular', 'results' => $popular]);
        }

        // The average meaning of everything the student borrowed.
        $taste = Vectors::average($borrowedMeanings);

        // The books to choose from: a copy is on the shelf, and this student never borrowed it.
        $candidates = DB::connection('lib_catalog')->select(
            "SELECT b.book_id FROM book AS b
             WHERE EXISTS (SELECT 1 FROM book_copy AS c
                           WHERE c.book_id = b.book_id AND c.status = 'available')
               AND b.book_id NOT IN (SELECT c.book_id
                                     FROM loan AS l
                                     JOIN book_copy AS c ON c.copy_id = l.copy_id
                                     WHERE l.account_id = ?)",
            [$me->account_id]
        );

        $rows = Vectors::nearest($taste, Vectors::ofBooks(array_column($candidates, 'book_id')), 10);

        return response()->json(['based_on' => 'your loans', 'results' => $rows]);
    }

    /**
     * GET /api/books/{id}/genre-suggestions (librarians): the 3 genres whose books
     * are nearest in meaning to this book. The librarian decides.
     */
    public function genreSuggestions(Request $request, int $id): JsonResponse
    {
        $this->requireLibrarian($request, 'Only librarians can set genres.');

        $book = Vectors::ofBooks([$id]);
        if (! $book) {
            abort(404, 'This book is not in the search index yet.');
        }
        $meaning = $book[$id];

        $suggestions = [];
        $genres = DB::connection('lib_catalog')->select('SELECT genre_id, name FROM genre ORDER BY name');
        foreach ($genres as $genre) {
            // The other books of this genre (the book itself does not count).
            $members = DB::connection('lib_catalog')->select(
                'SELECT book_id FROM book WHERE genre_id = ? AND book_id <> ?',
                [$genre->genre_id, $id]
            );
            $meanings = Vectors::ofBooks(array_column($members, 'book_id'));
            if (! $meanings) {
                continue;   // Comparing a genre needs at least one other indexed book.
            }

            $genreMeaning = Vectors::average($meanings);
            $distance = Vectors::distance($meaning, $genreMeaning);

            $suggestions[] = ['genre_id' => $genre->genre_id, 'name' => $genre->name, 'distance' => $distance];
        }

        // Sort closest genre first (smallest cosine distance), then keep the top 3.
        usort($suggestions, function ($a, $b) {
            if ($a['distance'] < $b['distance']) {
                return -1;
            }
            if ($a['distance'] > $b['distance']) {
                return 1;
            }
            return 0;
        });

        return response()->json(array_slice($suggestions, 0, 3));
    }

    // ---- Helpers ---------------------------------------------------------

    /**
     * The $limit books nearest in meaning to a list of 1,024 numbers.
     */
    private function nearestBooks(array $meaning, int $limit): array
    {
        return Vectors::nearest($meaning, Vectors::ofBooks(), $limit);
    }

    /**
     * Meaning list for smart search. Of the 5 nearest books, keep only those that are
     * close (distance under 0.55) and almost as close as the nearest one (at most 0.05
     * further), so loosely related books stay out. A misspelled word has no clear
     * meaning, so its list is usually empty and the spelling list does the work.
     */
    private function closeInMeaning(array $meaning): array
    {
        $nearest = $this->nearestBooks($meaning, 5);

        $bookIds = [];
        foreach ($nearest as $book) {
            $closeEnough = $book['distance'] < 0.55;
            $nearTheBest = $book['distance'] <= $nearest[0]['distance'] + 0.05;
            if ($closeEnough && $nearTheBest) {
                $bookIds[] = $book['book_id'];
            }
        }

        return $bookIds;
    }

    /**
     * Keyword list: title, Banglish title or an author contains the words. Book ids, A to Z.
     */
    private function keywordList(string $q): array
    {
        $rows = DB::connection('lib_catalog')->select(
            "SELECT b.book_id FROM book AS b
             WHERE b.title LIKE CONCAT('%', ?, '%')
                OR b.title_banglish LIKE CONCAT('%', ?, '%')
                OR EXISTS (SELECT 1 FROM book_author AS ba
                           JOIN author AS a ON a.author_id = ba.author_id
                           WHERE ba.book_id = b.book_id AND a.name LIKE CONCAT('%', ?, '%'))
             ORDER BY b.title",
            [$q, $q, $q]
        );

        return array_column($rows, 'book_id');
    }

    /**
     * Spelling list: books that share at least half of the search's trigrams.
     * Book ids, most shared pieces first.
     */
    private function spellingList(string $q): array
    {
        $pieces = Trigrams::of($q);
        if (! $pieces) {
            return [];
        }

        // One ? per piece: "?, ?, ?".
        $marks = implode(', ', array_fill(0, count($pieces), '?'));
        $needed = (int) ceil(count($pieces) / 2);

        // The values for the ?s: every piece, then the number needed.
        $params = $pieces;
        $params[] = $needed;

        $rows = DB::connection('lib_discovery')->select(
            "SELECT i.book_id, COUNT(*) AS shared
             FROM book_index_trigram AS t
             JOIN book_index AS i ON i.index_id = t.index_id
             WHERE t.trigram IN ($marks)
             GROUP BY i.book_id
             HAVING COUNT(*) >= ?
             ORDER BY shared DESC",
            $params
        );

        return array_column($rows, 'book_id');
    }
}
