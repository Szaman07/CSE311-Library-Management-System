<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    if (request()->prefers(['application/json', 'text/html']) === 'text/html'
        && is_file(public_path('library/index.html'))) {
        return redirect('/library/index.html');
    }

    return response()->json([
        'message' => 'Library Management System API. The pages are at http://localhost:5173.',
    ]);
});
