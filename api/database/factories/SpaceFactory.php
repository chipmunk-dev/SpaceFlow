<?php

namespace Database\Factories;

use App\Models\Space;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Space> */
class SpaceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'floor_id' => 1, 'code' => 'T'.fake()->unique()->numberBetween(100, 999), 'zone' => 'A',
            'kind' => 'desk', 'capacity' => 1, 'features' => ['power'], 'x_mm' => 1000, 'z_mm' => 1000, 'width_mm' => 1400, 'depth_mm' => 700,
        ];
    }
}
