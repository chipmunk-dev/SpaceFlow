<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class LoungeSeeder extends Seeder
{
    public function run(): void
    {
        $stamp = ['created_at' => now(), 'updated_at' => now()];
        DB::table('floors')->insertOrIgnore($stamp + [
            'id' => 1, 'name' => '성수 라운지', 'level' => '1F', 'width_mm' => 18000, 'depth_mm' => 12000,
        ]);
        foreach (range(1, 7) as $day) {
            DB::table('opening_hours')->insertOrIgnore([
                'floor_id' => 1, 'weekday' => $day, 'opens' => '09:00:00', 'closes' => '22:00:00',
            ]);
        }

        $resources = [];
        foreach (['A' => 8, 'B' => 8, 'C' => 6, 'M' => 2] as $zone => $size) {
            for ($i = 0; $i < $size; $i++) {
                [$x, $z, $options] = match ($zone) {
                    'A' => [1360 + 1810 * ($i % 4), 5980 + 3830 * intdiv($i, 4), ['power', 'quiet']],
                    'B' => [1125 + 2250 * $i, 1700, ['power', 'window']],
                    'C' => [8690 + 1800 * ($i % 3), 5980 + 3830 * intdiv($i, 3), ['power', 'monitor']],
                    'M' => [15530, 5700 + 3940 * $i, ['power', 'display']],
                };
                $room = $zone === 'M';
                $resources[] = $stamp + [
                    'id' => count($resources) + 1, 'floor_id' => 1, 'code' => sprintf('%s%02d', $zone, $i + 1),
                    'zone' => $zone, 'kind' => $room ? 'room' : 'desk', 'capacity' => $room ? 4 + $i * 2 : 1,
                    'features' => json_encode($options, JSON_THROW_ON_ERROR), 'x_mm' => $x, 'z_mm' => $z,
                    'width_mm' => $room ? 4040 : 1400, 'depth_mm' => $room ? 3420 : 700,
                ];
            }
        }
        DB::table('resources')->insertOrIgnore($resources);

        if (! app()->environment('local', 'testing')) {
            return;
        }

        foreach ([
            ['minji', '김민지', 'member'], ['hyunwoo', '이현우', 'member'], ['seoyeon', '박서연', 'operator'],
        ] as [$handle, $name, $role]) {
            $email = $handle.'@spaceflow.test';
            if (! User::where('email', $email)->exists()) {
                (new User)->forceFill(compact('name', 'email', 'role') + ['password' => 'SpaceFlow!24'])->save();
            }
        }
    }
}
