<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

abstract class Controller
{
    protected function requireLibrarian(Request $request, string $message): void
    {
        if ($request->user()->role !== 'librarian') {
            abort(403, $message);
        }
    }
}
