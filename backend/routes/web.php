<?php

use Illuminate\Support\Facades\Route;

// Opening the backend's own address in a browser shows the library pages.
Route::get('/', function () {
    return redirect('/library/index.html');
});
