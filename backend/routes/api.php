<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BookController;
use App\Http\Controllers\FineController;
use App\Http\Controllers\LoanController;
use App\Http\Controllers\MemberController;
use Illuminate\Support\Facades\Route;

// Every route here is served under /api, e.g. GET /api/books.

// {id} in a URL must be a number; anything else answers 404.
Route::pattern('id', '[0-9]+');

// Anyone can call these.
Route::post('/auth/register', [AuthController::class, 'register']);
Route::post('/auth/login', [AuthController::class, 'login']);

// Only signed-in users can call these; anyone else gets 401.
Route::middleware('auth:sanctum')->group(function () {
    // Sign-in
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::patch('/me', [AuthController::class, 'updateMe']);

    Route::get('/accounts', [MemberController::class, 'index']);
    Route::patch('/accounts/{id}', [MemberController::class, 'update']);

    Route::get('/books', [BookController::class, 'index']);
    Route::get('/loans', [LoanController::class, 'index']);
    Route::post('/loans', [LoanController::class, 'store']);
    Route::patch('/loans/{id}/return', [LoanController::class, 'markReturned']);

    // Fines: the amount comes from the loan_fine_status view; paying a 31+ day fine reissues the card.
    Route::get('/fines', [FineController::class, 'index']);
    Route::post('/fines', [FineController::class, 'store']);
});
