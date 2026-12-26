<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AvailabilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_seed_is_repeatable_and_exposes_real_geometry(): void
    {
        $this->lounge();
        $this->lounge();

        $response = $this->actingAs($this->member())->getJson('/api/v1/floors/1');

        $response->assertOk()->assertJsonCount(24, 'data.resources')->assertJsonCount(7, 'data.opening_hours')
            ->assertJsonPath('data.resources.10.code', 'B03')->assertJsonPath('data.resources.10.x_mm', 5625)
            ->assertJsonPath('data.resources.23.capacity', 6)->assertJsonPath('data.today', '2027-01-11');
        $this->assertDatabaseCount('users', 3);
        $this->getJson('/api/v1/floors/99')->assertNotFound();
    }

    public function test_availability_hides_member_identity_and_detects_partial_overlap(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());
        $url = '/api/v1/availability?'.http_build_query(['floor_id' => 1] + $this->payload(11, '10:30', '11:30'));

        $response = $this->actingAs($this->member('hyunwoo'))->getJson($url);

        $response->assertOk()->assertJsonPath('data.available_count', 23)
            ->assertJsonPath('data.items.10.status', 'taken')->assertJsonPath('data.my_booking_ids', [])
            ->assertJsonMissingPath('data.items.10.user_id')->assertJsonMissingPath('data.items.10.booking_id')
            ->assertDontSee('minji@spaceflow.test');
        $this->actingAs($this->member())->getJson($url)->assertJsonPath('data.items.10.status', 'mine')
            ->assertJsonCount(1, 'data.my_booking_ids');
    }

    public function test_filters_use_equipment_capacity_and_zones(): void
    {
        $this->lounge();
        $params = ['floor_id' => 1, 'starts_at' => '2027-01-12T01:00:00Z', 'ends_at' => '2027-01-12T02:00:00Z'];
        $this->actingAs($this->member());
        $this->getJson('/api/v1/availability?'.http_build_query($params + ['zone' => 'M', 'party_size' => 5]))
            ->assertOk()->assertJsonCount(1, 'data.items')->assertJsonPath('data.items.0.resource_id', 24);
        $this->getJson('/api/v1/availability?'.http_build_query($params + ['features' => ['monitor']]))
            ->assertOk()->assertJsonCount(6,'data.items');
    }
}
