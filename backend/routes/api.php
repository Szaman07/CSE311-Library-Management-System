<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AuthorController;
use App\Http\Controllers\CardRequestController;
use App\Http\Controllers\BookController;
use App\Http\Controllers\CopyController;
use App\Http\Controllers\DiscoveryController;
use App\Http\Controllers\FineController;
use App\Http\Controllers\GenreController;
use App\Http\Controllers\HoldController;
use App\Http\Controllers\LoanController;
use App\Http\Controllers\MemberController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\SectionController;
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
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'markRead']);

    // Members and cards
    Route::get('/accounts', [MemberController::class, 'index']);
    Route::get('/accounts/{id}', [MemberController::class, 'show']);
    Route::patch('/accounts/{id}', [MemberController::class, 'update']);
    Route::post('/accounts/{id}/cards', [MemberController::class, 'issueCard']);
    Route::get('/card-requests', [CardRequestController::class, 'index']);
    Route::post('/card-requests', [CardRequestController::class, 'store']);
    Route::patch('/card-requests/{id}', [CardRequestController::class, 'update']);

    // Catalogue
    Route::get('/books', [BookController::class, 'index']);
    Route::get('/books/{id}', [BookController::class, 'show']);
    Route::post('/books', [BookController::class, 'store']);
    Route::patch('/books/{id}', [BookController::class, 'update']);
    Route::delete('/books/{id}', [BookController::class, 'destroy']);
    Route::get('/isbn/{isbn}', [BookController::class, 'lookupIsbn']);
    Route::post('/books/{id}/copies', [CopyController::class, 'store']);
    Route::patch('/copies/{id}', [CopyController::class, 'update']);
    Route::post('/books/{id}/cover', [BookController::class, 'uploadCover']);
    Route::get('/authors', [AuthorController::class, 'index']);
    Route::post('/authors', [AuthorController::class, 'store']);
    Route::patch('/authors/{id}', [AuthorController::class, 'update']);
    Route::get('/genres', [GenreController::class, 'index']);
    Route::post('/genres', [GenreController::class, 'store']);
    Route::patch('/genres/{id}', [GenreController::class, 'update']);
    Route::get('/sections', [SectionController::class, 'index']);
    Route::post('/sections', [SectionController::class, 'store']);
    Route::patch('/sections/{id}', [SectionController::class, 'update']);

    // Loans
    Route::get('/loans', [LoanController::class, 'index']);
    Route::post('/loans', [LoanController::class, 'store']);
    Route::patch('/loans/{id}/return', [LoanController::class, 'markReturned']);
    Route::patch('/loans/{id}/renewal', [LoanController::class, 'requestRenewal']);
    Route::patch('/loans/{id}/renewal/verdict', [LoanController::class, 'renewalVerdict']);

    // Holds and fines
    Route::get('/holds', [HoldController::class, 'index']);
    Route::post('/holds', [HoldController::class, 'store']);
    Route::patch('/holds/{id}', [HoldController::class, 'update']);
    Route::get('/fines', [FineController::class, 'index']);
    Route::post('/fines', [FineController::class, 'store']);

    // Smart Discovery (lib_discovery; search by meaning also needs Ollama)
    Route::get('/discovery/status', [DiscoveryController::class, 'status']);
    Route::get('/search', [DiscoveryController::class, 'search']);
    Route::get('/books/{id}/similar', [DiscoveryController::class, 'similar']);
    Route::get('/recommendations', [DiscoveryController::class, 'recommendations']);
    Route::get('/books/{id}/genre-suggestions', [DiscoveryController::class, 'genreSuggestions']);
});
