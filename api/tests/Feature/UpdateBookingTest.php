<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UpdateBookingTest extends TestCase
{
    use RefreshDatabase;

    public function test_move_replaces_claims_even_with_partial_overlap_and_replays_once(): void
    {
        $this->lounge();
        $original = $this->reserveAs($this->member());
        $url = '/api/v1/bookings/'.$original['id'];
        $patch = $this->payload(12, '10:30', '12:00') + ['version' => 1];
        $key = $this->key();

        $response = $this->patchJson($url, $patch, $key);

        $response->assertOk()->assertJsonPath('data.id', $original['id'])->assertJsonPath('data.version', 2)
            ->assertJsonPath('data.code', 'B04')->assertJsonPath('data.ends_at', '2027-01-12T03:00:00Z');
        $this->patchJson($url, $patch, $key)->assertOk()->assertHeader('Idempotency-Replayed', 'true')
            ->assertExactJson($response->json());
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('slot_claims', 3);
        $this->assertDatabaseMissing('slot_claims', ['resource_id' => 11]);
        $this->assertDatabaseHas('slot_claims', ['resource_id' => 12, 'slot_start' => '2027-01-12 02:30:00']);
        $this->assertDatabaseCount('audit_logs', 2);
        $this->patchJson($url, $patch, $this->key())->assertConflict()->assertJsonPath('code', 'STALE_VERSION');
        $this->deleteJson($url, ['version' => 1], $this->key())->assertConflict()->assertJsonPath('code', 'STALE_VERSION');
        $this->assertDatabaseHas('bookings', ['id' => $original['id'], 'version' => 2, 'cancelled_at' => null]);
    }

    public function test_conflicting_move_restores_original_booking_and_all_claims(): void
    {
        $this->lounge();
        $owner = $this->member();
        $original = $this->reserveAs($owner);
        $this->reserveAs($this->member('hyunwoo'), 12);

        $response = $this->actingAs($owner)->patchJson('/api/v1/bookings/'.$original['id'],
            $this->payload(12) + ['version' => 1], $this->key());

        $response->assertConflict()->assertJsonPath('code', 'RESOURCE_BUSY');
        $this->assertDatabaseHas('bookings', ['id' => $original['id'], 'resource_id' => 11, 'version' => 1,
            'starts_at' => '2027-01-12 01:00:00', 'ends_at' => '2027-01-12 02:00:00']);
        foreach (['01:00:00', '01:30:00'] as $time) {
            $this->assertDatabaseHas('slot_claims', ['resource_id' => 11, 'user_id' => $owner->id,
                'booking_id' => $original['id'], 'slot_start' => '2027-01-12 '.$time]);
        }
        $this->assertDatabaseCount('slot_claims', 4);
        $this->assertDatabaseCount('audit_logs', 2);
        $this->assertDatabaseCount('request_keys', 2);
    }

    public function test_cancellation_just_before_start_is_idempotent_and_releases_entire_seat(): void
    {
        $this->lounge();
        $original = $this->reserveAs($this->member());
        $url = '/api/v1/bookings/'.$original['id'];
        $key = $this->key();
        $this->travelTo(CarbonImmutable::parse('2027-01-12T00:59:59Z'));

        $response = $this->deleteJson($url, ['version' => 1], $key);

        $response->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.version', 2);
        $this->deleteJson($url, ['version' => 1], $key)->assertHeader('Idempotency-Replayed', 'true')
            ->assertExactJson($response->json());
        $this->assertDatabaseEmpty('slot_claims');
        $this->getJson('/api/v1/me/bookings?status=cancelled')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/me/bookings?status=upcoming')->assertJsonCount(0, 'data');
        $this->reserveAs($this->member('hyunwoo'));
        $this->assertDatabaseCount('slot_claims', 2);
        $this->assertDatabaseCount('bookings', 2);
    }

    public function test_booking_is_locked_at_start_and_status_changes_at_exact_boundaries(): void
    {
        $this->lounge();
        $original = $this->reserveAs($this->member());
        $url = '/api/v1/bookings/'.$original['id'];
        $this->travelTo(CarbonImmutable::parse('2027-01-12T01:00:00Z'));
        $this->getJson('/api/v1/me/bookings?status=active')->assertOk()->assertJsonPath('data.0.status', 'active');
        $this->deleteJson($url, ['version' => 1], $this->key())->assertConflict()->assertJsonPath('code', 'LOCKED');
        $this->patchJson($url, $this->payload(12, '12:00', '13:00') + ['version' => 1], $this->key())
            ->assertConflict()->assertJsonPath('code', 'LOCKED');

        $this->travelTo(CarbonImmutable::parse('2027-01-12T02:00:00Z'));
        $this->getJson('/api/v1/me/bookings?status=completed')->assertJsonPath('data.0.status','completed');
        $this->getJson('/api/v1/me/bookings?status=active')->assertJsonCount(0,'data');
        $this->assertDatabaseCount('slot_claims',2);
    }
}
