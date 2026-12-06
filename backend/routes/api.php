<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\CardRequestController;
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
});
