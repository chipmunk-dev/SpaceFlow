<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class OccupancyReport
{
    /** Rewind activity changes at each slot boundary so a later closure cannot change an earlier day's capacity. */
    public function range(CarbonImmutable $from, CarbonImmutable $to, ?string $zone): array
    {
        $calendar = OperatingCalendar::forFloor();
        $spaces = DB::table('resources')->where('floor_id', 1)
            ->when($zone, fn ($query) => $query->where('zone', $zone))->pluck('active', 'id')->all();
        $claims = DB::table('slot_claims')->whereIn('resource_id', array_keys($spaces))
            ->where('slot_start', '>=', $from->utc())->where('slot_start', '<', $to->addDay()->utc())
            ->selectRaw('DATE(DATE_ADD(slot_start, INTERVAL 9 HOUR)) AS local_day, COUNT(booking_id) AS reserved, COUNT(block_id) AS blocked')
            ->groupBy('local_day')->get()->keyBy('local_day');
        $changes = DB::table('audit_logs')->where('action', 'floor.configure')->where('entity_id', 1)
            ->where('created_at', '>=', $from->utc())->orderByDesc('created_at')->orderByDesc('id')
            ->get(['created_at', 'before'])->all();

        $cursor = 0;
        $active = array_sum($spaces);
        $rows = [];
        for ($day = $to; $day >= $from; $day = $day->subDay()) {
            $date = $day->toDateString();
            $hours = $calendar->on($date, $day->isoWeekday());
            $gross = 0;
            if ($hours && ! $hours['closed']) {
                $open = $day->setTimeFromTimeString($hours['opens'])->utc();
                $close = $day->setTimeFromTimeString($hours['closes'])->utc();
                for ($time = $close->subMinutes(TimeWindow::MINUTES); $time >= $open; $time = $time->subMinutes(TimeWindow::MINUTES)) {
                    while (isset($changes[$cursor]) && $changes[$cursor]->created_at > $time->toDateTimeString()) {
                        $change = $changes[$cursor++];
                        $before = json_decode($change->before, true, flags: JSON_THROW_ON_ERROR);
                        foreach ($before['resources'] as $item) {
                            $id = $item['id'];
                            if (isset($spaces[$id])) {
                                $active += (int) $item['active'] - (int) $spaces[$id];
                                $spaces[$id] = (int) $item['active'];
                            }
                        }
                    }
                    $gross += $active;
                }
            }
            $booked = (int) ($claims[$date]->reserved ?? 0);
            $blocked = (int) ($claims[$date]->blocked ?? 0);
            $rows[] = ['date' => $date] + $this->totals($booked, $blocked, max(0, $gross - $blocked));
        }
        $total = $this->totals(array_sum(array_column($rows, 'reserved')), array_sum(array_column($rows, 'blocked')), array_sum(array_column($rows, 'capacity')));

        return ['from' => $from->toDateString(), 'to' => $to->toDateString(), 'zone' => $zone, 'days' => array_reverse($rows), 'total' => $total];
    }

    private function totals(int $reserved, int $blocked, int $capacity): array
    {
        return ['reserved' => $reserved, 'blocked' => $blocked, 'capacity' => $capacity,
            'rate' => $capacity > 0 ? round($reserved * 100 / $capacity,1) : null];
    }
}
