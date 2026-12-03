<?php

namespace App\Services;

use Illuminate\Support\Str;

// Splits text into 3-letter pieces (trigrams) for spelling-tolerant search.
class Trigrams
{
    /**
     * "Harry Potter" gives __h, _ha, har, arr, rry, ry_, __p, _po, pot, ott, tte, ter, er_.
     * Each word is padded with _ so its first and last letters count too.
     * Every piece is listed once.
     */
    public static function of(string $text): array
    {
        $pieces = [];

        // Drop accents first: "Brontë" becomes "Bronte". The database treats ë and e as the
        // same letter, so "të_" and "te_" would otherwise count as one piece listed twice.
        $text = Str::ascii($text);

        // Lower case, then cut the text into words of letters and digits.
        $words = preg_split('/[^\p{L}\p{M}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY);

        foreach ($words as $word) {
            $padded = '__'.$word.'_';
            for ($start = 0; $start + 3 <= mb_strlen($padded); $start++) {
                $pieces[] = mb_substr($padded, $start, 3);
            }
        }

        return array_values(array_unique($pieces));
    }
}
