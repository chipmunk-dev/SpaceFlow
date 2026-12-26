<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BookingPolicyTest extends TestCase
{
    use RefreshDatabase;

    public function test_another_user_cannot_view_or_change_someone_elses_booking(): void
    {
        $this->lounge();
        $original = $this->reserveAs($this->member());
        $url = '/api/v1/bookings/'.$original['id'];

        $this->actingAs($this->member('hyunwoo'));
        $this->patchJson($url, $this->payload(12) + ['version' => 1], $this->key())->assertNotFound()
            ->assertJsonMissingPath('data')->assertDontSee('minji@spaceflow.test');
        $this->deleteJson($url, ['version' => 1], $this->key())->assertNotFound();
        $this->getJson('/api/v1/me/bookings')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/availability?'.http_build_query(['floor_id' => 1, 'editing_id' => $original['id']] + $this->payload()))
            ->assertNotFound();
        $this->assertDatabaseCount('slot_claims', 2);
        $this->assertDatabaseCount('audit_logs', 1);
    }

    public function test_members_cannot_read_or_modify_operations(): void
    {
        $this->lounge();
        $this->actingAs($this->member());
        $this->getJson('/api/v1/admin/bookings?date=2027-01-12')->assertForbidden();
        $this->postJson('/api/v1/admin/blocks', $this->payload() + ['reason' => '점검'], $this->key())->assertForbidden();
        $this->deleteJson('/api/v1/admin/blocks/1', [], $this->key())->assertForbidden();
        $this->assertDatabaseEmpty('blocks');
    }

    public function test_operator_cannot_create_personal_bookings_or_cancel_for_members(): void
    {
        $this->lounge();
        $original = $this->reserveAs($this->member());
        $this->actingAs($this->member('seoyeon'));
        $this->postJson('/api/v1/bookings', $this->payload(12), $this->key())->assertForbidden();
        $this->deleteJson('/api/v1/bookings/'.$original['id'], ['version' => 1], $this->key())->assertNotFound();
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('slot_claims',2);
    }
}
