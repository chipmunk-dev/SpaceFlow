<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OperationsTest extends TestCase
{
    use RefreshDatabase;

    private const DAY = '/api/v1/admin/bookings?date=2027-01-12';

    private const BLOCKS = '/api/v1/admin/blocks';

    public function test_only_the_operator_sees_the_first_conflicting_half_hour_of_a_longer_slot(): void
    {
        $this->lounge();
        $this->reserveAs($this->member(), 11);
        $url = '/api/v1/availability?'.http_build_query(['floor_id' => 1] + $this->payload(11, '09:00', '13:00'));
        $this->actingAs($this->member('hyunwoo'))->getJson($url)->assertOk()
            ->assertJsonMissingPath('data.items.10.first_conflict');
        $this->actingAs($this->member('seoyeon'))->postJson(self::BLOCKS, $this->payload(11, '11:30', '13:00') + ['reason' => '모니터 확인'], $this->key())->assertCreated();
        $this->getJson($url)->assertOk()->assertJsonMissingPath('data.items.11.first_conflict')
            ->assertJsonPath('data.items.10.first_conflict.kind', 'booking')
            ->assertJsonPath('data.items.10.first_conflict.starts_at', '2027-01-12T01:00:00Z')
            ->assertJsonPath('data.items.10.first_conflict.ends_at', '2027-01-12T01:30:00Z')
            ->assertJsonMissingPath('data.items.10.first_conflict.user_id');
        $this->getJson('/api/v1/availability?'.http_build_query(['floor_id' => 1] + $this->payload(11, '12:00', '13:00')))
            ->assertJsonPath('data.items.10.first_conflict.kind', 'block')
            ->assertJsonPath('data.items.10.first_conflict.starts_at', '2027-01-12T03:00:00Z');
    }

    public function test_maintenance_prevents_booking_and_adjusts_capacity_until_released(): void
    {
        $this->lounge();
        $this->reserveAs($this->member(), 12);
        $operator = $this->member('seoyeon');
        $input = $this->payload(11, '10:00', '14:00') + ['reason' => '전원 교체'];
        $key = $this->key();
        $response = $this->actingAs($operator)->postJson(self::BLOCKS, $input, $key)->assertCreated();
        $this->postJson(self::BLOCKS, $input, $key)->assertHeader('Idempotency-Replayed', 'true')
            ->assertExactJson($response->json());
        $id = $response->json('data.id');

        $this->getJson(self::DAY)->assertOk()->assertJsonCount(1, 'data.bookings')->assertJsonCount(1, 'data.blocks')
            ->assertJsonPath('data.blocks.0.reason', '전원 교체')->assertJsonPath('data.blocks.0.code', 'B03')
            ->assertJsonPath('data.stats.reserved', 2)->assertJsonPath('data.stats.blocked', 8)
            ->assertJsonPath('data.stats.capacity', 616)->assertJsonPath('data.stats.rate', 0.3)
            ->assertDontSee('minji@spaceflow.test');
        $this->postJson(self::BLOCKS, $input, $this->key())->assertConflict()->assertJsonPath('code', 'RESOURCE_BLOCKED');
        $this->actingAs($this->member('hyunwoo'))->postJson('/api/v1/bookings', $this->payload(), $this->key())
            ->assertConflict()->assertJsonPath('code', 'RESOURCE_BLOCKED');
        $this->getJson('/api/v1/availability?'.http_build_query(['floor_id' => 1] + $this->payload()))
            ->assertJsonPath('data.items.10.status', 'blocked')->assertDontSee('전원 교체');
        $this->actingAs($operator)->deleteJson(self::BLOCKS.'/'.$id, [], $this->key())->assertOk();
        $this->deleteJson(self::BLOCKS.'/'.$id, [], $this->key())->assertConflict()->assertJsonPath('code', 'ALREADY_RELEASED');
        $this->getJson(self::DAY)->assertJsonPath('data.stats.blocked', 0)->assertJsonPath('data.stats.capacity', 624);
        $this->assertDatabaseCount('slot_claims', 2);
        $this->reserveAs($this->member('hyunwoo'));
    }

    public function test_block_cannot_displace_a_booking(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());

        $this->actingAs($this->member('seoyeon'))->postJson(self::BLOCKS,
            $this->payload(11, '09:00', '10:30') + ['reason' => '시설 정비'], $this->key())
            ->assertConflict()->assertJsonPath('code', 'RESOURCE_BUSY');

        $this->assertDatabaseEmpty('blocks');
        $this->assertDatabaseCount('slot_claims', 2);
    }

    public function test_release_preserves_historical_slots_and_the_current_half_hour(): void
    {
        $this->lounge();
        $id = $this->actingAs($this->member('seoyeon'))->postJson(self::BLOCKS,
            $this->payload(11, '09:00', '17:00') + ['reason' => '조명 교체'], $this->key())->assertCreated()->json('data.id');
        $this->travelTo(CarbonImmutable::parse('2027-01-12T01:01:00Z'));

        $this->deleteJson(self::BLOCKS.'/'.$id, [], $this->key())->assertOk()
            ->assertJsonPath('data.available_from', '2027-01-12T01:30:00Z');
        $this->assertDatabaseCount('slot_claims', 3);
        $this->assertDatabaseHas('slot_claims', ['block_id' => $id, 'slot_start' => '2027-01-12 01:00:00']);
        $this->getJson(self::DAY)->assertJsonCount(0, 'data.blocks')->assertJsonPath('data.stats.blocked', 3)
            ->assertJsonPath('data.stats.capacity', 621);
    }

    public function test_closed_days_have_no_bookable_hours_or_rate(): void
    {
        $this->lounge();
        DB::table('opening_hours')->where('weekday', 2)->update(['closed' => 1]);
        $this->actingAs($this->member('seoyeon'))->getJson(self::DAY)
            ->assertJsonPath('data.stats.capacity', 0)->assertJsonPath('data.stats.rate', null);
        $this->actingAs($this->member())->postJson('/api/v1/bookings', $this->payload(), $this->key())
            ->assertUnprocessable()->assertJsonValidationErrors('starts_at');
    }
}
