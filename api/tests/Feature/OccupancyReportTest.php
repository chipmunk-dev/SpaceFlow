<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OccupancyReportTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/admin/stats?from=2027-01-11&to=2027-01-12';

    private const FLOOR = '/api/v1/admin/floors/1';

    public function test_zone_totals_and_weighted_rate_with_a_closed_day_and_a_block(): void
    {
        $this->lounge();
        $member = $this->member();
        $this->reserveAs($member);
        $this->actingAs($this->member('seoyeon'))->postJson('/api/v1/admin/blocks',
            $this->payload(12, '10:00', '12:00') + ['reason' => '시설 점검'], $this->key())->assertCreated();
        $change = ['version' => 1, 'effective_on' => '2027-01-12', 'opening_hours' => [
            ['weekday' => 2, 'opens' => '10:00', 'closes' => '12:00', 'closed' => 0],
            ['weekday' => 3, 'opens' => '09:00', 'closes' => '22:00', 'closed' => 1],
        ]];
        $this->patchJson(self::FLOOR, $change, $this->key())->assertOk();
        $this->getJson(self::API.'&zone=B')->assertOk()->assertJsonCount(2, 'data.days')
            ->assertJsonPath('data.days.0.capacity', 208)->assertJsonPath('data.days.1.capacity', 28)
            ->assertJsonPath('data.days.1.blocked', 4)->assertJsonPath('data.days.1.rate', 7.1)
            ->assertJsonPath('data.total.reserved', 2)->assertJsonPath('data.total.capacity', 236)
            ->assertJsonPath('data.total.rate', 0.8);
        $this->getJson('/api/v1/admin/bookings?date=2027-01-12&zone=A')->assertJsonCount(0, 'data.bookings')
            ->assertJsonCount(0, 'data.blocks')->assertJsonPath('data.stats.capacity', 32);
        $this->getJson('/api/v1/admin/stats?from=2027-01-13&to=2027-01-13')
            ->assertJsonPath('data.total.rate', null)->assertJsonPath('data.total.capacity', 0);
    }

    public function test_past_active_counts_are_restored_to_the_half_hour_before_each_change(): void
    {
        $this->lounge();
        $this->actingAs($this->member('seoyeon'));
        $toggle = fn (int $version, bool $active): array => ['version' => $version, 'resources' => [['id' => 11, 'active' => $active]]];
        $this->patchJson(self::FLOOR, $toggle(1, false), $this->key())->assertOk();
        $this->getJson(self::API.'&zone=B')->assertJsonPath('data.days.0.capacity', 183)
            ->assertJsonPath('data.days.1.capacity', 182);
        $this->travelTo(CarbonImmutable::parse('2027-01-12T01:00:00Z'));
        $this->patchJson(self::FLOOR, $toggle(2, true), $this->key())->assertOk();
        $this->getJson(self::API.'&zone=B')->assertJsonPath('data.days.0.capacity', 183)
            ->assertJsonPath('data.days.1.capacity', 206);
        $this->getJson(self::API.'&zone=C')->assertJsonPath('data.days.0.capacity', 156)
            ->assertJsonPath('data.days.1.capacity', 156);
    }

    public function test_only_an_operator_can_view_a_valid_date_range(): void
    {
        $this->lounge();
        $this->actingAs($this->member())->getJson(self::API)->assertForbidden();
        $this->actingAs($this->member('seoyeon'))->getJson(self::API.'&zone=X')->assertUnprocessable();
        $this->getJson('/api/v1/admin/stats?from=2027-01-12&to=2027-01-11')->assertUnprocessable();
        $this->getJson('/api/v1/admin/stats?from=2027-01-12&to=2027-02-12')->assertUnprocessable();
    }
}
