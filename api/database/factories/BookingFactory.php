<?php

namespace Database\Factories;

use App\Models\Booking;
use App\Models\Space;
use App\Models\User;
use App\Services\TimeWindow;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Booking> */
class BookingFactory extends Factory
{
    public function definition(): array
    {
        $start = CarbonImmutable::tomorrow(TimeWindow::ZONE)->setHour(10)->utc();

        return ['user_id' => User::factory(), 'resource_id' => Space::factory(), 'starts_at' => $start, 'ends_at' => $start->addHour(), 'party_size' => 1];
    }
}
