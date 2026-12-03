<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Throwable;

// Talks to Ollama, the free program that runs the bge-m3 model on this PC.
class Ollama
{
    /**
     * Turns a piece of text into 1,024 numbers that describe what it means.
     * Texts about similar things get similar numbers.
     *
     * Returns null when Ollama is not running, has no bge-m3, or takes longer
     * than $seconds. Search waits 5 seconds at most, so it never hangs.
     * (A call usually takes 0.05 seconds; after the PC sits idle, about 1.)
     */
    public static function meaningOf(string $text, int $seconds = 5): ?array
    {
        try {
            $response = Http::timeout($seconds)->post('http://127.0.0.1:11434/api/embed', [
                'model' => 'bge-m3',
                'input' => $text,
                'keep_alive' => '30m',   // keep the model loaded, so the next call is fast
            ]);
        } catch (Throwable) {
            return null;   // Ollama is off, or too slow
        }

        if (! $response->successful()) {
            return null;   // for example, bge-m3 was never downloaded
        }

        return $response->json('embeddings.0');
    }
}
