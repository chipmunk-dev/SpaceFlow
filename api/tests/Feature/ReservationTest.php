<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ReservationTest extends TestCase
{
    use RefreshDatabase;

    public function test_booking_one_hour_creates_one_record_two_utc_claims_and_private_history(): void
    {
        $this->lounge();
        $member = $this->member();

        $response = $this->actingAs($member)->postJson('/api/v1/bookings', $this->payload(), $this->key());

        $response->assertCreated()->assertJsonPath('data.code', 'B03')->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.starts_at', '2027-01-12T01:00:00Z')->assertJsonPath('data.ends_at', '2027-01-12T02:00:00Z')
            ->assertJsonPath('data.status', 'upcoming');
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('slot_claims', 2);
        foreach (['01:00:00', '01:30:00'] as $slot) {
            $this->assertDatabaseHas('slot_claims', [
                'user_id' => $member->id, 'resource_id' => 11, 'booking_id' => $response->json('data.id'),
                'slot_start' => '2027-01-12 '.$slot,
            ]);
        }
        $this->assertDatabaseHas('audit_logs', ['action' => 'booking.create', 'actor_id' => $member->id]);
        $this->getJson('/api/v1/me/bookings?status=upcoming')->assertOk()->assertJsonPath('data.0.id', $response->json('data.id'));
        $this->actingAs($this->member('hyunwoo'))->getJson('/api/v1/me/bookings')->assertJsonCount(0, 'data');
    }

    public static function invalidRequests(): array
    {
        return [
            'past' => [['starts_at' => '2027-01-11T09:00:00+09:00'], 'starts_at'],
            'quarter hour' => [['starts_at' => '2027-01-12T10:15:00+09:00'], 'starts_at'],
            'second offset' => [['ends_at' => '2027-01-12T11:00:02+09:00'], 'ends_at'],
            'offset absent' => [['starts_at' => '2027-01-12T10:00:00'], 'starts_at'],
            'nonexistent date' => [['starts_at' => '2027-02-30T10:00:00+09:00'], 'starts_at'],
            'too early' => [['starts_at' => '2027-01-12T08:30:00+09:00'], 'starts_at'],
            'out of order' => [['starts_at' => '2027-01-12T11:00:00+09:00'], 'ends_at'],
            'too long' => [['ends_at' => '2027-01-12T14:30:00+09:00'], 'ends_at'],
            'crosses midnight' => [['ends_at' => '2027-01-13T00:30:00+09:00'], 'ends_at'],
            'after closing' => [['starts_at' => '2027-01-12T21:00:00+09:00', 'ends_at' => '2027-01-12T22:30:00+09:00'], 'starts_at'],
            'day 15' => [['starts_at' => '2027-01-25T10:00:00+09:00', 'ends_at' => '2027-01-25T11:00:00+09:00'], 'starts_at'],
            'desk for two' => [['party_size' => 2], 'party_size'],
            'over capacity' => [['resource_id' => 23, 'party_size' => 5], 'party_size'],
            'spoof owner' => [['user_id' => 2], 'user_id'],
            'spoof role' => [['role' => 'operator'], 'role'],
            'noninteger' => [['resource_id' => 2.5], 'resource_id'],
        ];
    }

    #[DataProvider('invalidRequests')]
    public function test_invalid_input_returns_422_and_leaves_no_claims(array $changes, string $field): void
    {
        $this->lounge();

        $result = $this->actingAs($this->member())->postJson('/api/v1/bookings', $changes + $this->payload(), $this->key());

        $result->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->assertDatabaseEmpty('slot_claims');
        $this->assertDatabaseEmpty('bookings');
        $this->assertDatabaseEmpty('request_keys');
    }

    public function test_max_duration_on_last_day_and_closing_boundary_are_valid(): void
    {
        $this->lounge();
        $body = ['party_size' => 6] + $this->payload(24, '18:00', '22:00', '2027-01-24');

        $this->actingAs($this->member())->postJson('/api/v1/bookings', $body, $this->key())
            ->assertCreated()->assertJsonPath('data.code', 'M02')->assertJsonPath('data.party_size', 6);
        $this->assertDatabaseCount('slot_claims', 8);
    }

    public function test_replay_returns_same_response_and_different_input_returns_409(): void
    {
        $this->lounge();
        $key = $this->key();
        $this->actingAs($this->member());
        $original = $this->postJson('/api/v1/bookings', $this->payload(), $key)->assertCreated();

        $this->postJson('/api/v1/bookings', $this->payload(), $key)->assertCreated()
            ->assertHeader('Idempotency-Replayed', 'true')->assertExactJson($original->json());
        $this->postJson('/api/v1/bookings', $this->payload(12), $key)->assertConflict()->assertJsonPath('code', 'KEY_REUSED');
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('audit_logs', 1);
    }

    public function test_missing_key_returns_422(): void
    {
        $this->lounge();
        $this->actingAs($this->member())->postJson('/api/v1/bookings', $this->payload())->assertUnprocessable()->assertJsonValidationErrors('key');
        $this->assertDatabaseEmpty('slot_claims');
    }

    public function test_overlap_is_rejected_but_adjacent_times_succeed(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());

        $this->actingAs($this->member('hyunwoo'))->postJson('/api/v1/bookings', $this->payload(11, '10:30', '11:30'), $this->key())
            ->assertConflict()->assertJsonPath('code', 'RESOURCE_BUSY');
        $this->postJson('/api/v1/bookings', $this->payload(11, '11:00', '12:00'), $this->key())->assertCreated();
        $this->assertDatabaseCount('bookings', 2);
        $this->assertDatabaseCount('slot_claims', 4);
    }

    public function test_one_member_cannot_book_two_seats_for_the_same_time(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());
        $this->postJson('/api/v1/bookings', $this->payload(12), $this->key())->assertConflict()->assertJsonPath('code','MEMBER_BUSY');
        $this->assertDatabaseMissing('bookings',['resource_id' => 12]);
    }
}
