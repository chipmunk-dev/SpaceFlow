<?php

namespace App\Http\Controllers;

use App\Http\Requests\BookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\ReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class BookingController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', 'in:upcoming,active,completed,cancelled'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $query = Booking::where('user_id', $request->user()->id)->with('space');
        $now = now();
        match ($filters['status'] ?? null) {
            'cancelled' => $query->whereNotNull('cancelled_at'),
            'completed' => $query->whereNull('cancelled_at')->where('ends_at', '<=', $now),
            'active' => $query->whereNull('cancelled_at')->where('starts_at', '<=', $now)->where('ends_at', '>', $now),
            'upcoming' => $query->whereNull('cancelled_at')->where('starts_at', '>', $now),
            default => null,
        };

        return BookingResource::collection(
            $query->orderByRaw('CASE WHEN cancelled_at IS NULL AND ends_at > ? THEN 0 ELSE 1 END', [$now])
                ->orderByRaw('CASE WHEN cancelled_at IS NULL AND ends_at > ? THEN starts_at END ASC', [$now])
                ->orderByDesc('starts_at')->orderByDesc('id')->paginate(24)
        );
    }

    public function store(BookingRequest $request, ReservationService $service): JsonResponse
    {
        Gate::authorize('create', Booking::class);

        return $service->save($request->user(), $request->validated());
    }

    public function update(BookingRequest $request, Booking $booking, ReservationService $service): JsonResponse
    {
        Gate::authorize('update', $booking);

        return $service->save($request->user(), $request->validated(), $booking->id);
    }

    public function destroy(BookingRequest $request, Booking $booking, ReservationService $service): JsonResponse
    {
        Gate::authorize('delete', $booking);

        return $service->cancel($request->user(), $booking->id, $request->validated());
    }
}
