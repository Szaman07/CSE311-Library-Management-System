<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

// The meaning vectors in lib_discovery.book_index, and how close two of them are.
// XAMPP's MariaDB 10.4 has no VECTOR type, so each book's 1,024 numbers are stored as
// JSON text ("[0.0123, -0.0456, ...]") and the maths below is done in PHP.
class Vectors
{
    /**
     * The meanings of some books, as [book_id => [1,024 numbers]].
     * With no book ids it reads every indexed book.
     */
    public static function ofBooks(?array $bookIds = null): array
    {
        $db = DB::connection('lib_discovery');
        if ($bookIds === null) {
            $rows = $db->select('SELECT book_id, meaning FROM book_index WHERE meaning IS NOT NULL');
        } elseif ($bookIds === []) {
            return [];
        } else {
            $marks = implode(', ', array_fill(0, count($bookIds), '?'));
            $rows = $db->select(
                "SELECT book_id, meaning FROM book_index WHERE meaning IS NOT NULL AND book_id IN ($marks)",
                array_values($bookIds)
            );
        }

        $meanings = [];
        foreach ($rows as $row) {
            $meanings[$row->book_id] = json_decode($row->meaning);
        }

        return $meanings;
    }

    /**
     * How far apart two meanings are (cosine distance): 0 when they point the same way,
     * about 1 when they have nothing in common. MariaDB 11.8's VEC_DISTANCE_COSINE
     * gives the same number.
     */
    public static function distance(array $a, array $b): float
    {
        $dot = 0.0;
        $lengthA = 0.0;
        $lengthB = 0.0;
        for ($i = 0; $i < count($a); $i++) {
            $dot += $a[$i] * $b[$i];
            $lengthA += $a[$i] * $a[$i];
            $lengthB += $b[$i] * $b[$i];
        }

        // A zero vector has no direction. Give it the neutral score instead of dividing by zero.
        if ($lengthA == 0 || $lengthB == 0) {
            return 1.0;
        }
        return 1 - $dot / (sqrt($lengthA) * sqrt($lengthB));
    }

    /**
     * The $limit books nearest to $meaning, nearest first: book_id, title and distance.
     * $candidates are the books to choose from, as [book_id => meaning] (see ofBooks()).
     */
    public static function nearest(array $meaning, array $candidates, int $limit): array
    {
        $distances = [];
        foreach ($candidates as $bookId => $other) {
            $distances[$bookId] = self::distance($meaning, $other);
        }
        asort($distances);   // smallest distance first, keeping the book ids

        $titleRows = DB::connection('lib_catalog')->select('SELECT book_id, title FROM book');
        $titles = [];
        foreach ($titleRows as $row) {
            $titles[$row->book_id] = $row->title;
        }

        $nearest = [];
        foreach ($distances as $bookId => $distance) {
            if (count($nearest) === $limit) {
                break;
            }
            $nearest[] = ['book_id' => $bookId, 'title' => $titles[$bookId], 'distance' => $distance];
        }

        return $nearest;
    }

    /**
     * The average of some meanings: add them up number by number, then divide by
     * how many there are.
     */
    public static function average(array $meanings): array
    {
        $sum = array_fill(0, 1024, 0.0);
        foreach ($meanings as $numbers) {
            for ($i = 0; $i < 1024; $i++) {
                $sum[$i] += $numbers[$i];
            }
        }

        $count = max(count($meanings), 1);
        for ($i = 0; $i < 1024; $i++) {
            $sum[$i] = $sum[$i] / $count;
        }

        return $sum;
    }
}
