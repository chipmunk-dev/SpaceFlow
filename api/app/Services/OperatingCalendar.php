<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class OperatingCalendar
{
    /** @param array<int,array> $baseline
     * @param  list<array>  $versions
     */
    private function __construct(private readonly array $baseline, private array $versions) {}

    public static function forFloor(int $id = 1): self
    {
        $hours = DB::table('opening_hours')->where('floor_id', $id)->orderBy('weekday')
            ->get(['weekday', 'opens', 'closes', 'closed'])->map(fn (object $row): array => (array) $row)->keyBy('weekday')->all();
        $versions = DB::table('opening_hour_versions')->where('floor_id', $id)->orderBy('effective_on')->orderBy('weekday')
            ->get(['weekday', 'opens', 'closes', 'closed', 'effective_on'])->map(fn (object $row): array => (array) $row)->all();

        return new self($hours, $versions);
    }

    /** Proposed changes shadow the same weekday and effective date only. */
    public function proposed(string $date, array $rows): self
    {
        $next = clone $this;
        foreach ($rows as $row) {
            $next->versions[] = $row + ['effective_on' => $date];
        }

        return $next;
    }

    public function on(string $date, int $weekday): ?array
    {
        $result = $this->baseline[$weekday] ?? null;
        $latest = '';
        foreach ($this->versions as $row) {
            if ($row['weekday'] === $weekday && $row['effective_on'] <= $date && $latest <= $row['effective_on']) {
                $latest = $row['effective_on'];
                unset($row['effective_on']);
                $result = $row;
            }
        }

        return $result;
    }

    public function week(string $date): array
    {
        return array_map(fn (int $day): ?array => $this->on($date, $day), range(1, 7));
    }

    public function future(string $today): array
    {
        return array_values(array_filter($this->versions, fn (array $row): bool => $row['effective_on'] > $today));
    }

    public function dates(CarbonImmutable $start, int $days): array
    {
        $result = [];
        for ($i = 0; $i < $days; $i++) {
            $day = $start->addDays($i);
            $result[$day->toDateString()] = $this->on($day->toDateString(), $day->isoWeekday());
        }

        return $result;
    }

    public function allows(CarbonImmutable $start, CarbonImmutable $end): bool
    {
        $day = $this->on($start->toDateString(), $start->isoWeekday());

        return $day && ! $day['closed'] && $start->isSameDay($end)
            && $start->toTimeString() >= $day['opens'] && $end->toTimeString() <= $day['closes'];
    }
}
