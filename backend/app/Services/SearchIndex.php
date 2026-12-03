<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

// Keeps lib_discovery up to date without anyone pressing a button.
//
// Every index row remembers source_hash: an md5 of the text its meaning was made from
// (title, authors, section and description). catchUp() compares that with the books as
// they are now, and indexes again every book that is new, changed, or still waiting for
// its meaning because Ollama was off. The catalogue calls it through
// GET /api/discovery/status and GET /api/search, so a book a librarian adds or edits
// is searchable the next time anyone opens the catalogue.
class SearchIndex
{
    // At most this many books are indexed per request, so a search never waits long.
    const BOOKS_PER_REQUEST = 10;

    /**
     * Every book with its authors and section name as plain text.
     */
    public static function books(): array
    {
        return DB::connection('lib_catalog')->select(
            "SELECT b.book_id, b.title, b.title_banglish, b.description, g.name AS genre,
                    (SELECT GROUP_CONCAT(a.name ORDER BY a.author_id SEPARATOR ', ')
                       FROM book_author AS ba
                       JOIN author AS a ON a.author_id = ba.author_id
                      WHERE ba.book_id = b.book_id) AS authors
             FROM book AS b
             LEFT JOIN genre AS g ON g.genre_id = b.genre_id
             ORDER BY b.book_id"
        );
    }

    /**
     * The text the model reads: "Life of Pi by Yann Martel. Fiction. After a shipwreck, ..."
     */
    public static function textOf(object $book): string
    {
        return $book->title.' by '.$book->authors.'. '.$book->genre.'. '.$book->description;
    }

    /**
     * Writes one book's index row and its trigrams. $meaning is null when Ollama is off:
     * the book can then be found by its words already, and gets its meaning later.
     */
    public static function save(object $book, ?array $meaning): void
    {
        $db = DB::connection('lib_discovery');

        // The words that spelling-tolerant search compares against.
        $words = $book->title.' '.$book->title_banglish.' '.$book->authors;

        $json = null;
        if ($meaning !== null) {
            $json = json_encode($meaning);   // the 1,024 numbers as JSON text: "[0.12, -0.03, ...]"
        }

        // One transaction per book: its index row and its trigrams change together.
        $db->transaction(function () use ($db, $book, $json, $words) {
            // Remove the old index row. Its trigrams go too (ON DELETE CASCADE).
            $db->delete('DELETE FROM book_index WHERE book_id = ?', [$book->book_id]);

            $db->insert(
                'INSERT INTO book_index (book_id, meaning, source_hash) VALUES (?, ?, ?)',
                [$book->book_id, $json, md5(self::textOf($book))]
            );
            $indexId = $db->getPdo()->lastInsertId();

            foreach (Trigrams::of($words) as $piece) {
                $db->insert(
                    'INSERT INTO book_index_trigram (index_id, trigram) VALUES (?, ?)',
                    [$indexId, $piece]
                );
            }
        });
    }

    /**
     * Indexes the books that are new, changed, or still without a meaning.
     * Answers how many books it indexed.
     */
    public static function catchUp(): int
    {
        // What the index holds now: book_id -> its row.
        $indexed = [];
        $rows = DB::connection('lib_discovery')->select(
            'SELECT book_id, source_hash, meaning IS NOT NULL AS has_meaning FROM book_index'
        );
        foreach ($rows as $row) {
            $indexed[$row->book_id] = $row;
        }

        $done = 0;
        $ollamaAnswers = true;
        foreach (self::books() as $book) {
            if ($done >= self::BOOKS_PER_REQUEST) {
                break;
            }

            $row = $indexed[$book->book_id] ?? null;
            $changed = $row === null || $row->source_hash !== md5(self::textOf($book));
            $waitingForMeaning = $row !== null && ! $row->has_meaning;
            if (! $changed && ! $waitingForMeaning) {
                continue;   // up to date
            }

            $meaning = null;
            if ($ollamaAnswers) {
                $meaning = Ollama::meaningOf(self::textOf($book));
                if ($meaning === null) {
                    $ollamaAnswers = false;   // Ollama is off: do not wait for it again in this request
                }
            }

            // Only the meaning was missing and Ollama is still off: leave the row as it is.
            if (! $changed && $meaning === null) {
                continue;
            }

            self::save($book, $meaning);
            $done++;
        }

        return $done;
    }
}
