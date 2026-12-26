<?php

namespace Database\Seeders;

use App\Models\User;
use App\Services\MaintenanceService;
use App\Services\ReservationService;
use App\Services\TimeWindow;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Initial local examples only. Never reset a member's live schedule on restart. */
class ExampleScheduleSeeder extends Seeder
{
    public function run(ReservationService $reservations, MaintenanceService $maintenance): void
    {
        if (! app()->environment('local') || DB::table('bookings')->exists() || DB::table('blocks')->exists()) {
            return;
        }

        DB::transaction(function () use ($reservations, $maintenance): void {
            $profiles = [];
            for ($i = 1; $i <= 5; $i++) {
                $profiles[] = User::firstOrCreate(['email' => "sample-$i@example.invalid"], [
                    'name' => "예시 회원 $i", 'password' => Str::random(64),
                ])->refresh();
            }
            $operator = User::where('email', 'seoyeon@spaceflow.test')->firstOrFail();
            $codes = DB::table('resources')->pluck('id', 'code');
            $firstDay = CarbonImmutable::today(TimeWindow::ZONE);
            foreach (range(1, TimeWindow::DAYS - 1) as $offset) {
                $day = $firstDay->addDays($offset);
                $cases = $offset === 1
                    ? [['A02', 19, 4], ['B02', 20, 2], ['B06', 21, 3], ['C04', 20, 1], ['M01', 20, 2]]
                    : [['A0'.($offset % 8 + 1), 18, 5], ['B0'.($offset % 4 + 5), 19, 5],
                        ['C0'.($offset % 6 + 1), 20, 3], ['M0'.($offset % 2 + 1), 23, 3], ['A0'.(($offset + 3) % 8 + 1), 26, 4]];
                foreach ($cases as $i => [$code,$slot,$length]) {
                    $reservations->save($profiles[$i], $this->input($day, $codes[$code], $slot, $length) + [
                        'party_size' => str_starts_with($code, 'M') ? 4 : 1,
                    ]);
                }
                if ($offset === 1) {
                    $maintenance->create($operator, $this->input($day, $codes['A07'], 18, 8) + ['reason' => '의자 교체']);
                }
            }
        });
    }

    private function input(CarbonImmutable $day, int $resource, int $slot, int $length): array
    {
        $start = $day->addMinutes(30 * $slot);

        return [
            'resource_id' => $resource, 'key' => (string) Str::uuid(),
            'starts_at' => $start->toIso8601String(), 'ends_at' => $start->addMinutes(30 * $length)->toIso8601String(),
        ];
    }
}
