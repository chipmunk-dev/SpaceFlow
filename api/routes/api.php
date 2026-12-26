<?php

use App\Http\Controllers\BookingController;
use App\Http\Controllers\FloorController;
use App\Http\Controllers\FloorSettingsController;
use App\Http\Controllers\OperationsController;
use App\Http\Controllers\SessionController;
use App\Http\Resources\MemberResource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('v1.')->group(function (): void {
    Route::get('session', fn (Request $request) => response()->json([
        'data' => $request->user() ? (new MemberResource($request->user()))->resolve() : null,
    ]))->name('session');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('me', [SessionController::class, 'current'])->name('me');
        Route::get('floors/{floor}', [FloorController::class, 'show'])->whereNumber('floor')->name('floor');
        Route::get('availability', [FloorController::class, 'availability'])->name('availability');
        Route::get('me/bookings', [BookingController::class, 'index'])->name('bookings.index');

        Route::middleware('throttle:writes')->group(function (): void {
            Route::post('bookings', [BookingController::class, 'store'])->name('bookings.store');
            Route::patch('bookings/{booking}', [BookingController::class, 'update'])->whereNumber('booking')->name('bookings.update');
            Route::delete('bookings/{booking}', [BookingController::class, 'destroy'])->whereNumber('booking')->name('bookings.destroy');
        });

        Route::middleware('can:operate')->prefix('admin')->name('admin.')->group(function (): void {
            Route::get('floors/{floor}', [FloorSettingsController::class, 'show'])->whereNumber('floor')->name('floors.show');
            Route::post('floors/{floor}/preview', [FloorSettingsController::class, 'preview'])->whereNumber('floor')->middleware('throttle:60,1')->name('floors.preview');
            Route::patch('floors/{floor}', [FloorSettingsController::class, 'update'])->whereNumber('floor')->middleware('throttle:writes')->name('floors.update');
            Route::get('stats', [OperationsController::class, 'stats'])->name('stats');
            Route::get('bookings', [OperationsController::class, 'index'])->name('day');
            Route::post('blocks', [OperationsController::class, 'store'])->middleware('throttle:writes')->name('blocks.store');
            Route::delete('blocks/{block}', [OperationsController::class, 'destroy'])->whereNumber('block')->middleware('throttle:writes')->name('blocks.destroy');
        });
    });
});
