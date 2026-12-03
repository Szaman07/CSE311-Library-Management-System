<?php

namespace App\Console\Commands;

use App\Services\Ollama;
use App\Services\Trigrams;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

// Run it with: php artisan library:index
// Run it again after adding or editing books, so search knows about them.
class IndexBooks extends Command
{
    protected $signature = 'library:index {--save-sql : Also write database/06_discovery_index.sql}';

    protected $description = 'Smart Discovery: rebuild the search index (meaning and trigrams) of every book';

    public function handle(): int
    {
        // Every book, with its authors and genre as plain text.
        $books = DB::connection('lib_catalog')->select(
            "SELECT b.book_id, b.title, b.title_banglish, b.description, g.name AS genre,
                    (SELECT GROUP_CONCAT(a.name SEPARATOR ', ')
                       FROM book_author AS ba
                       JOIN author AS a ON a.author_id = ba.author_id
                      WHERE ba.book_id = b.book_id) AS authors
             FROM book AS b
             LEFT JOIN genre AS g ON g.genre_id = b.genre_id
             ORDER BY b.book_id"
        );

        $db = DB::connection('lib_discovery');

        foreach ($books as $book) {
            // The text the model reads: "Life of Pi by Yann Martel. Fiction. After a shipwreck, ..."
            $text = $book->title.' by '.$book->authors.'. '.$book->genre.'. '.$book->description;

            // The first call loads the model, which can take 20 seconds, so wait up to 60.
            $meaning = Ollama::meaningOf($text, 60);
            if ($meaning === null) {
                $this->error('Ollama did not answer. Start Ollama, run "ollama pull bge-m3", then try again.');

                return self::FAILURE;
            }

            // The words that spelling-tolerant search compares against.
            $words = $book->title.' '.$book->title_banglish.' '.$book->authors;

            // One transaction per book: its index row and its trigrams change together.
            $db->transaction(function () use ($db, $book, $meaning, $words) {
                // Remove the old index row. Its trigrams go too (ON DELETE CASCADE).
                $db->delete('DELETE FROM book_index WHERE book_id = ?', [$book->book_id]);

                // The 1,024 numbers are stored as JSON text: "[0.12, -0.03, ...]".
                $db->insert(
                    'INSERT INTO book_index (book_id, meaning) VALUES (?, ?)',
                    [$book->book_id, json_encode($meaning)]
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

        $this->info('Indexed '.count($books).' books.');

        if ($this->option('save-sql')) {
            $this->saveSql();
        }

        return self::SUCCESS;
    }

    /**
     * Writes the index as INSERT statements into database/06_discovery_index.sql.
     * The first start loads that file, so a PC without Ollama still gets the index
     * of the sample books.
     */
    private function saveSql(): void
    {
        $db = DB::connection('lib_discovery');
        $lines = [
            '-- Smart Discovery index of the sample books.',
            '-- Made by: php artisan library:index --save-sql (do not edit by hand).',
            '-- It lets the library work without Ollama: read-alikes, recommendations',
            '-- and spelling-tolerant search use these rows.',
            'USE lib_discovery;',
            '',
        ];

        // One INSERT per book for its meaning and one for its trigrams, so the file
        // loads quickly and every statement stays far below MySQL's 1 MB packet limit.
        $rows = $db->select('SELECT index_id, book_id, meaning FROM book_index ORDER BY index_id');
        foreach ($rows as $row) {
            $lines[] = "INSERT INTO book_index (index_id, book_id, meaning) VALUES ($row->index_id, $row->book_id, '$row->meaning');";

            $pieces = $db->select('SELECT trigram FROM book_index_trigram WHERE index_id = ? ORDER BY trigram', [$row->index_id]);
            $values = [];
            foreach ($pieces as $piece) {
                $values[] = '('.$row->index_id.', '.$db->getPdo()->quote($piece->trigram).')';
            }
            if ($values) {
                $lines[] = 'INSERT INTO book_index_trigram (index_id, trigram) VALUES '.implode(', ', $values).';';
            }
        }

        $file = base_path('../database/06_discovery_index.sql');
        file_put_contents($file, implode("\n", $lines)."\n");
        $this->info('Saved '.$file);
    }
}
