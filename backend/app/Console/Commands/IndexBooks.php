<?php

namespace App\Console\Commands;

use App\Services\Ollama;
use App\Services\SearchIndex;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

// Run it with: php artisan library:index
// Rebuilds the whole index. Not needed after adding or editing a book: the library indexes
// new and changed books by itself (app/Services/SearchIndex.php).
class IndexBooks extends Command
{
    protected $signature = 'library:index {--save-sql : Also write database/06_discovery_index.sql}';

    protected $description = 'Smart Discovery: rebuild the search index (meaning and trigrams) of every book';

    public function handle(): int
    {
        $books = SearchIndex::books();

        foreach ($books as $book) {
            // The first call loads the model, which can take 20 seconds, so wait up to 60.
            $meaning = Ollama::meaningOf(SearchIndex::textOf($book), 60);
            if ($meaning === null) {
                $this->error('Ollama did not answer. Start Ollama, run "ollama pull bge-m3", then try again.');

                return self::FAILURE;
            }
            SearchIndex::save($book, $meaning);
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
        $rows = $db->select('SELECT index_id, book_id, meaning, source_hash FROM book_index ORDER BY index_id');
        foreach ($rows as $row) {
            $lines[] = "INSERT INTO book_index (index_id, book_id, meaning, source_hash) VALUES ($row->index_id, $row->book_id, '$row->meaning', '$row->source_hash');";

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
