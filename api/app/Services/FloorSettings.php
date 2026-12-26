<?php

namespace App\Services;

use App\Models\Space;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class FloorSettings
{
    public function __construct(private readonly WriteTransaction $writes, private readonly LayoutRules $layout) {}

    public function read(int $floor): array
    {
        return DB::transaction(function () use ($floor): array {
            $info = $this->getFloor($floor);
            $calendar = OperatingCalendar::forFloor($floor);
            $today = CarbonImmutable::today(TimeWindow::ZONE)->toDateString();
            $history = DB::table('audit_logs')->join('users', 'users.id', '=', 'audit_logs.actor_id')
                ->where('action', 'floor.configure')->where('entity_id', $floor)->orderByDesc('audit_logs.id')
                ->limit(20)->get(['before', 'after', 'users.name', 'audit_logs.created_at'])
                ->map(function (object $log): array {
                    $data = json_decode($log->after, true, flags: JSON_THROW_ON_ERROR);
                    $prior = json_decode($log->before, true, flags: JSON_THROW_ON_ERROR);

                    return ['version' => $data['version'], 'operator' => $log->name,
                        'at' => CarbonImmutable::parse($log->created_at, 'UTC')->toIso8601ZuluString(),
                        'codes' => array_column($data['resources'], 'code'),
                        'before' => ['resources' => $prior['resources'], 'opening_hours' => $prior['opening_hours']],
                        'after' => ['resources' => $data['resources'], 'opening_hours' => $data['opening_hours']],
                        'weekdays' => array_column($data['opening_hours'], 'weekday'), 'effective_on' => $data['effective_on']];
                });

            return ['version' => $info->version, 'today' => $today, 'resources' => $this->spaces($floor),
                'opening_hours' => $calendar->week($today), 'upcoming_hours' => $calendar->future($today),
                'fixed' => LayoutRules::FIXED, 'history' => $history];
        });
    }

    public function preview(int $floor, array $input): array
    {
        return DB::transaction(fn (): array => $this->prepare($this->getFloor($floor), $input)['review']);
    }

    public function update(User $actor, int $floor, array $input): JsonResponse
    {
        abort_unless($floor === 1, 404);

        return $this->writes->run($actor, 'floor.configure/'.$floor, $input, 200, function () use ($actor, $floor, $input): array {
            $info = DB::table('floors')->find($floor);
            $changes = $this->prepare($info, $input);
            $review = $changes['review'];
            if ($review['blocking_count'] > 0) {
                throw new Conflict('FLOOR_CONFLICT', ['review' => $review], '기존 예약이나 점검과 충돌합니다. 표시된 항목을 확인해 주세요.');
            }
            $before = $changes['before'];
            $after = $changes['after'];
            $ids = array_column($after['resources'], 'id');
            if ($ids) {
                $this->writes->lockSpaces(...$ids);
                // Reserve an internal code so that a pair of valid desk codes can be exchanged atomically.
                foreach ($after['resources'] as $item) {
                    DB::table('resources')->where('id', $item['id'])->update(['code' => '~'.$item['id']]);
                }
                foreach ($after['resources'] as $item) {
                    $id = $item['id'];
                    unset($item['id'],$item['kind'],$item['zone'],$item['width_mm'],$item['depth_mm']);
                    $item['features'] = json_encode($item['features'], JSON_THROW_ON_ERROR);
                    DB::table('resources')->where('id', $id)->update($item + ['updated_at' => now()]);
                }
            }
            foreach ($after['opening_hours'] as $row) {
                DB::table('opening_hour_versions')->updateOrInsert(
                    ['floor_id' => $floor, 'weekday' => $row['weekday'], 'effective_on' => $after['effective_on']],
                    ['opens' => $row['opens'], 'closes' => $row['closes'], 'closed' => $row['closed'], 'floor_version' => $after['version']]
                );
            }
            DB::table('floors')->where('id', $floor)->update(['version' => $after['version'], 'updated_at' => now()]);
            $this->writes->record($actor, 'floor.configure', $floor, $before, $after);

            return $review + ['version' => $after['version']];
        }, exclusiveFloor: true);
    }

    private function getFloor(int $floor): object
    {
        abort_unless($floor === 1, 404);

        return DB::table('floors')->where('id', $floor)->sharedLock()->firstOrFail();
    }

    private function spaces(int $floor): array
    {
        return Space::where('floor_id', $floor)->orderBy('id')
            ->get(['id', 'code', 'zone', 'kind', 'capacity', 'features', 'x_mm', 'z_mm', 'width_mm', 'depth_mm', 'rotation', 'active'])->toArray();
    }

    /** Normalise the prospective layout without changing any resource or releasing any claim. */
    private function prepare(object $floor, array $input): array
    {
        if ($floor->version !== (int) $input['version']) {
            throw new Conflict('STALE_VERSION', ['current_version' => $floor->version], '다른 화면에서 운영 설정이 변경됐습니다. 최신 설정을 불러와 주세요.');
        }
        $original = array_column($this->spaces($floor->id), null, 'id');
        $proposed = $original;
        $changed = [];
        foreach ($input['resources'] ?? [] as $row) {
            $id = (int) $row['id'];
            if (! isset($original[$id])) {
                throw ValidationException::withMessages(['resources' => '존재하지 않는 공간입니다.']);
            }
            foreach (['id', 'capacity', 'rotation', 'x_mm', 'z_mm'] as $field) {
                if (isset($row[$field])) {
                    $row[$field] = (int) $row[$field];
                }
            }
            if (isset($row['active'])) {
                $row['active'] = (bool) $row['active'];
            }
            if (isset($row['features'])) {
                $row['features'] = array_values(array_unique($row['features']));
                if (! array_diff($row['features'], $original[$id]['features']) && ! array_diff($original[$id]['features'], $row['features'])) {
                    $row['features'] = $original[$id]['features'];
                }
            }
            $proposed[$id] = array_replace($original[$id], $row);
            if ($proposed[$id] !== $original[$id]) {
                $changed[$id] = $proposed[$id];
            }
        }
        $this->layout->check($proposed, $floor);
        $calendar = OperatingCalendar::forFloor($floor->id);
        $date = $input['effective_on'] ?? null;
        [$previousHours,$hours] = $this->hours($calendar, $date, $input['opening_hours'] ?? []);
        if (! $changed && ! $hours) {
            throw ValidationException::withMessages(['resources' => '변경된 항목이 없습니다.']);
        }
        $effective = $hours ? $date : null;
        $next = $hours ? $calendar->proposed($date, $hours) : $calendar;
        $impacts = $this->impacts($original, $changed, $next, $effective, array_column($hours, 'weekday'));
        $before = ['version' => $floor->version, 'effective_on' => $effective, 'resources' => array_values(array_intersect_key($original, $changed)), 'opening_hours' => $previousHours];
        $after = ['version' => $floor->version + 1, 'effective_on' => $effective, 'resources' => array_values($changed), 'opening_hours' => $hours];
        $review = ['changed_spaces' => count($changed), 'changed_days' => count($hours), 'effective_on' => $effective,
            'affected_count' => count($impacts), 'blocking_count' => count(array_filter($impacts, fn (array $item): bool => $item['blocking'])),
            'impacts' => $impacts];

        return compact('before', 'after', 'review');
    }

    private function hours(OperatingCalendar $calendar, ?string $date, array $rows): array
    {
        $today = CarbonImmutable::today(TimeWindow::ZONE);
        if ($rows && (! $date || $date <= $today->toDateString() || $date > $today->addYear()->toDateString())) {
            throw ValidationException::withMessages(['effective_on' => '영업시간은 내일부터 1년 이내에 적용할 수 있습니다.']);
        }
        $before = [];
        $next = [];
        foreach ($rows as $item) {
            $row = ['weekday' => (int) $item['weekday'], 'opens' => substr($item['opens'], 0, 5).':00',
                'closes' => substr($item['closes'], 0, 5).':00', 'closed' => (int) $item['closed']];
            if ($row['opens'] >= $row['closes']) {
                throw ValidationException::withMessages(['opening_hours' => '마감 시각은 개점보다 늦어야 합니다.']);
            }
            $old = $calendar->on($date, $row['weekday']);
            if ($row != $old) {
                $before[] = $old;
                $next[] = $row;
            }
        }

        return [$before, $next];
    }

    private function impacts(array $original, array $changed, OperatingCalendar $calendar, ?string $date, array $days): array
    {
        $rows = [];
        foreach (['bookings', 'blocks'] as $table) {
            $booking = $table === 'bookings';
            $query = DB::table($table)->whereNull($booking ? 'cancelled_at' : 'released_at')->where('ends_at', '>', now())
                ->whereIn('resource_id', array_keys($original));
            if (! $days) {
                $query->whereIn('resource_id', array_keys($changed));
            }
            $columns = ['id', 'resource_id', 'starts_at', 'ends_at'];
            if ($booking) {
                $columns[] = 'party_size';
            }
            foreach ($query->get($columns) as $item) {
                $id = $item->resource_id;
                $old = $original[$id];
                $new = $changed[$id] ?? $old;
                $start = CarbonImmutable::parse($item->starts_at, 'UTC')->setTimezone(TimeWindow::ZONE);
                $end = CarbonImmutable::parse($item->ends_at, 'UTC')->setTimezone(TimeWindow::ZONE);
                $hoursConflict = $date && $start->toDateString() >= $date && in_array($start->isoWeekday(), $days, true)
                    && ! $calendar->allows($start, $end);
                if (! isset($changed[$id]) && ! $hoursConflict) {
                    continue;
                }
                $moved = $old['x_mm'] !== $new['x_mm'] || $old['z_mm'] !== $new['z_mm'] || $old['rotation'] !== $new['rotation'];
                $reason = match (true) {
                    ! $new['active'] => '운영 중지 불가',
                    $booking && $new['capacity'] < $item->party_size => '기존 예약 '.$item->party_size.'명 · 새 정원 '.$new['capacity'].'명',
                    $hoursConflict => '새 영업시간 밖',
                    $moved && $start->lessThanOrEqualTo(now()) => '사용 중 이동 불가',
                    default => null,
                };
                $rows[] = ['kind' => $booking ? 'booking' : 'block', 'id' => $item->id, 'resource_id' => $id, 'code' => $old['code'],
                    'starts_at' => $start->toIso8601ZuluString(), 'ends_at' => $end->toIso8601ZuluString(),
                    'blocking' => $reason !== null, 'reason' => $reason ?? ($moved ? '위치 변경 · 일정 유지' : '공간 정보 변경 · 일정 유지')];
            }
        }
        usort($rows,fn (array $a,array $b): int => ($b['blocking'] <=> $a['blocking']) ?: ($a['starts_at'] <=> $b['starts_at']) ?: ($a['id'] <=> $b['id']));

        return $rows;
    }
}
