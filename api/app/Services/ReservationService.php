<?php

namespace App\Services;

use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Space;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ReservationService
{
    public function __construct(private readonly WriteTransaction $writes) {}

    public function save(User $actor, array $input, ?int $id = null): JsonResponse
    {
        $op = $id === null ? 'booking.create' : 'booking.update';

        return $this->writes->run($actor, $op.'/'.$id, $input, $id === null ? 201 : 200, function () use ($actor, $input, $id, $op): array {
            $target = (int) $input['resource_id'];
            $booking = $id ? $this->ownedBooking($actor, $id) : new Booking;
            $this->writes->lockSpaces($target, $booking->resource_id ?? $target);
            $space = Space::lockForUpdate()->findOrFail($target);
            if (! $space->active || $input['party_size'] > $space->capacity) {
                throw ValidationException::withMessages(['party_size' => '선택한 공간의 정원이나 운영 상태를 확인해 주세요.']);
            }

            $window = TimeWindow::from($input);
            $window->check();
            $before = null;
            if ($id) {
                $this->assertEditable($booking, (int) $input['version']);
                $before = $booking->attributesToArray();
                DB::table('slot_claims')->where('booking_id', $id)->delete();
            }

            $overlap = DB::table('slot_claims')->whereIn('slot_start', $window->slots());
            $existing = (clone $overlap)->where('resource_id', $target)->lockForUpdate()->first();
            if ($existing) {
                throw new Conflict($existing->block_id ? 'RESOURCE_BLOCKED' : 'RESOURCE_BUSY');
            }
            if ((clone $overlap)->where('user_id', $actor->id)->lockForUpdate()->first()) {
                throw new Conflict('MEMBER_BUSY');
            }

            $booking->user_id = $actor->id;
            $booking->resource_id = $space->id;
            $booking->starts_at = $window->start->utc();
            $booking->ends_at = $window->end->utc();
            $booking->party_size = (int) $input['party_size'];
            $booking->version = $id ? $booking->version + 1 : 1;
            $booking->save();
            $this->writes->reserve($window, $space->id, $booking->id, $actor->id, null);
            $this->writes->record($actor, $op, $booking->id, $before, $booking->attributesToArray());

            return (new BookingResource($booking->setRelation('space', $space)))->resolve();
        });
    }

    public function cancel(User $actor, int $id, array $input): JsonResponse
    {
        return $this->writes->run($actor, 'booking.cancel/'.$id, $input, 200, function () use ($actor, $id, $input): array {
            $booking = $this->ownedBooking($actor, $id);
            $this->writes->lockSpaces($booking->resource_id);
            $this->assertEditable($booking, (int) $input['version']);
            $before = $booking->attributesToArray();
            DB::table('slot_claims')->where('booking_id', $id)->delete();
            $booking->cancelled_at = now();
            $booking->version++;
            $booking->save();
            $this->writes->record($actor, 'booking.cancel', $id, $before, $booking->attributesToArray());

            return (new BookingResource($booking->load('space')))->resolve();
        });
    }

    private function ownedBooking(User $actor, int $id): Booking
    {
        return Booking::where('user_id', $actor->id)->lockForUpdate()->findOrFail($id);
    }

    private function assertEditable(Booking $booking, int $version): void
    {
        if ($booking->version !== $version) {
            throw new Conflict('STALE_VERSION');
        }
        if ($booking->status() !== 'upcoming') {
            throw new Conflict('LOCKED');
        }
    }
}
