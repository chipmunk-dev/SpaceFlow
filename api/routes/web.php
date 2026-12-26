<?php

use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['application' => 'SpaceFlow']));
Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:sign-in')->name('login');
Route::post('/logout', [SessionController::class, 'destroy'])->middleware('auth')->name('logout');
