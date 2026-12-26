<?php

namespace App\Services;

use App\Models\Space;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class AvailabilityService
{
    public function read(User $user, array $filters): array
    {
        $window = TimeWindow::from($filters);
        $window->check();
        $resources = Space::query()->where('floor_id', 1)->where('active', true)
            ->where('capacity', '>=', (int) ($filters['party_size'] ?? 1))
            ->when($filters['zone'] ?? null, fn ($q, $zone) => $q->where('zone', $zone))
            ->whereJsonContains('features', $filters['features'] ?? [])
            ->orderBy('id')->pluck('id');
        $query = DB::table('slot_claims')->whereIn('slot_start', $window->slots());
        if (isset($filters['editing_id'])) {
            $editing = (int) $filters['editing_id'];
            abort_unless(DB::table('bookings')->where('user_id', $user->id)->where('id', $editing)
                ->whereNull('cancelled_at')->where('starts_at', '>', now())->exists(), 404);
            $query->where(fn ($q) => $q->whereNull('booking_id')->orWhere('booking_id', '!=', $editing));
        }
        $claims = $query->orderBy('slot_start')->get(['resource_id', 'user_id', 'block_id', 'booking_id', 'slot_start']);
        $own = $claims->where('user_id', $user->id)->pluck('booking_id')->unique()->values();
        $groups = $claims->groupBy('resource_id');
        $items = $resources->map(function (int $id) use ($groups, $user): array {
            $matches = $groups->get($id, collect());
            $status = match (true) {
                $matches->contains('user_id', $user->id) => 'mine',
                $matches->whereNotNull('block_id')->isNotEmpty() => 'blocked',
                $matches->isNotEmpty() => 'taken',
                default => 'available',
            };

            $row = ['resource_id' => $id, 'status' => $status];
            if ($user->isOperator() && $matches->isNotEmpty()) {
                $first = $matches->first();
                $at = CarbonImmutable::parse($first->slot_start, 'UTC');
                $row['first_conflict'] = [
                    'kind' => $first->block_id ? 'block' : 'booking',
                    'starts_at' => $at->toIso8601ZuluString(),
                    'ends_at' => $at->addMinutes(TimeWindow::MINUTES)->toIso8601ZuluString(),
                ];
            }

            return $row;
        });

        return [
            'checked_at' => CarbonImmutable::now()->toIso8601ZuluString(),
            'available_count' => $items->where('status', 'available')->count(),
            'my_booking_ids' => $own,
            'items' => $items,
        ];
    }
}
