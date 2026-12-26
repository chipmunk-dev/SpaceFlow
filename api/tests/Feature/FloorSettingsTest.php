<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class FloorSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/floors/1';

    private function edit(array $space, int $version = 1): array
    {
        return ['version' => $version, 'resources' => [$space + ['id' => 11]]];
    }

    private function timetable(int $day = 2, string $start = '10:30', int $closed = 0, string $date = '2027-01-12'): array
    {
        return ['version' => 1, 'effective_on' => $date, 'opening_hours' => [
            ['weekday' => $day, 'opens' => $start, 'closes' => '20:00', 'closed' => $closed],
        ]];
    }

    public function test_guests_and_members_cannot_read_preview_or_update(): void
    {
        $this->lounge();
        $input = $this->edit(['capacity' => 2]);
        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($this->member())->getJson(self::URL)->assertForbidden();
        $this->postJson(self::URL.'/preview', $input)->assertForbidden();
        $this->patchJson(self::URL, $input, $this->key())->assertForbidden();
        $this->assertDatabaseHas('floors', ['id' => 1, 'version' => 1]);
    }

    public function test_a_preview_preserves_the_old_position_and_commit_only_moves_the_selected_seat_once(): void
    {
        $this->lounge();
        $reservation = $this->reserveAs($this->member());
        $this->actingAs($this->member('seoyeon'));
        $this->getJson(self::URL)->assertOk()->assertJsonCount(24, 'data.resources')->assertJsonCount(7, 'data.opening_hours');
        $patch = $this->edit(['x_mm' => 5775, 'z_mm' => 2000, 'rotation' => 90, 'code' => 'B03A', 'features' => ['power', 'monitor']]);
        $key = $this->key();

        $this->postJson(self::URL.'/preview', $patch)->assertOk()->assertJsonPath('data.blocking_count', 0)
            ->assertJsonPath('data.affected_count', 1)->assertJsonPath('data.impacts.0.code', 'B03');
        $this->assertDatabaseHas('resources', ['id' => 11, 'code' => 'B03', 'x_mm' => 5625]);
        $this->assertDatabaseMissing('audit_logs', ['action' => 'floor.configure']);
        $response = $this->patchJson(self::URL, $patch, $key)->assertOk()->assertJsonPath('data.version', 2);
        $this->patchJson(self::URL, $patch, $key)->assertOk()->assertHeader('Idempotency-Replayed', 'true')->assertExactJson($response->json());
        $this->patchJson(self::URL, $this->edit(['rotation' => 180]), $key)->assertConflict()->assertJsonPath('code', 'KEY_REUSED');
        $this->patchJson(self::URL, $patch, $this->key())->assertConflict()->assertJsonPath('code', 'STALE_VERSION');
        $this->assertDatabaseHas('resources', ['id' => 11, 'code' => 'B03A', 'x_mm' => 5775, 'z_mm' => 2000, 'rotation' => 90]);
        $this->assertDatabaseHas('bookings', ['id' => $reservation['id'], 'resource_id' => 11, 'version' => 1]);
        $this->assertDatabaseCount('slot_claims', 2);
        $this->assertDatabaseCount('audit_logs', 2);
        $this->getJson(self::URL)->assertJsonPath('data.history.0.version', 2)->assertJsonPath('data.history.0.codes.0', 'B03A')
            ->assertJsonPath('data.history.0.before.resources.0.x_mm', 5625)
            ->assertJsonPath('data.history.0.after.resources.0.x_mm', 5775)
            ->assertJsonMissingPath('data.history.0.actor_id');
        $this->actingAs($this->member())->getJson('/api/v1/floors/1')->assertJsonPath('data.resources.10.code', 'B03A')
            ->assertJsonPath('data.resources.10.features.1', 'monitor');
        $this->getJson('/api/v1/me/bookings')->assertJsonPath('data.0.code', 'B03A');
    }

    public function test_changed_floor_invalidates_old_confirmation_screens_but_not_a_successful_replay(): void
    {
        $this->lounge();
        $operator = $this->member('seoyeon');
        $member = $this->member();
        $input = $this->payload() + ['party_size' => 1, 'floor_version' => 1];
        $key = $this->key();
        $booking = $this->actingAs($member)->postJson('/api/v1/bookings', $input, $key)->assertCreated();
        $this->actingAs($operator)->patchJson(self::URL, $this->edit(['code' => 'B03-S']), $this->key())->assertOk();
        $this->postJson('/api/v1/admin/blocks', $this->payload(12) + ['reason' => '설비 점검', 'floor_version' => 1], $this->key())
            ->assertConflict()->assertJsonPath('code', 'FLOOR_CHANGED');
        $this->actingAs($member)->postJson('/api/v1/bookings', $input, $key)
            ->assertCreated()->assertHeader('Idempotency-Replayed', 'true')->assertExactJson($booking->json());
        $this->postJson('/api/v1/bookings', $this->payload(12, '12:00', '13:00') + ['party_size' => 1, 'floor_version' => 1], $this->key())
            ->assertConflict()->assertJsonPath('code', 'FLOOR_CHANGED')->assertJsonPath('current_version', 2);
        $this->patchJson('/api/v1/bookings/'.$booking->json('data.id'), $this->payload(12) + ['version' => 1, 'party_size' => 1, 'floor_version' => 1], $this->key())
            ->assertConflict()->assertJsonPath('code', 'FLOOR_CHANGED');
        $this->assertDatabaseCount('blocks', 0);
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseHas('bookings', ['resource_id' => 11, 'version' => 1]);
        $this->assertDatabaseCount('slot_claims', 2);
        $this->postJson('/api/v1/bookings', $this->payload(12, '12:00', '13:00') + ['party_size' => 1, 'floor_version' => 2], $this->key())
            ->assertCreated();
    }

    public static function invalidEdits(): array
    {
        return [
            'seat for two' => [['capacity' => 2]],
            'too many in room' => [['id' => 23, 'capacity' => 7]],
            'decimal position' => [['x_mm' => 1.5]],
            'wall' => [['x_mm' => 110]],
            'exit' => [['x_mm' => 5750, 'z_mm' => 10600]],
            'nearby seat' => [['x_mm' => 7700]],
            'chair clearance' => [['id' => 1, 'z_mm' => 8250]],
            'rotated chair' => [['rotation' => 90, 'x_mm' => 5000]],
            'invalid rotation' => [['rotation' => 45]],
            'unknown feature' => [['features' => ['admin']]],
            'duplicate code' => [['code' => 'M02']],
            'html code' => [['code' => '<b>']],
            'unknown seat' => [['id' => 100, 'code' => 'NEW']],
            'changing kind' => [['kind' => 'room']],
        ];
    }

    #[DataProvider('invalidEdits')]
    public function test_invalid_floor_edits_leave_no_trace(array $edit): void
    {
        $this->lounge();
        $this->actingAs($this->member('seoyeon'))->patchJson(self::URL, $this->edit($edit), $this->key())->assertUnprocessable();
        $this->assertDatabaseEmpty('request_keys');
        $this->assertDatabaseEmpty('audit_logs');
        $this->assertDatabaseHas('floors', ['id' => 1, 'version' => 1]);
    }

    public function test_a_conflicting_reservation_after_preview_rolls_back_the_batch(): void
    {
        $this->lounge();
        $input = $this->edit(['id' => 23, 'capacity' => 3]);
        $input['resources'][] = ['id' => 11, 'active' => false];
        $admin = $this->member('seoyeon');
        $this->actingAs($admin)->postJson(self::URL.'/preview', $input)->assertJsonPath('data.blocking_count', 0);
        $this->actingAs($this->member())->postJson('/api/v1/bookings', ['party_size' => 4] + $this->payload(23), $this->key())->assertCreated();
        $this->actingAs($admin)->patchJson(self::URL, $input, $this->key())->assertConflict()
            ->assertJsonPath('code', 'FLOOR_CONFLICT')->assertJsonPath('review.blocking_count', 1)
            ->assertJsonPath('review.impacts.0.code', 'M01');
        $this->assertDatabaseHas('resources', ['id' => 23, 'capacity' => 4]);
        $this->assertDatabaseHas('resources', ['id' => 11, 'active' => 1]);
        $this->assertDatabaseCount('slot_claims', 2);
    }

    public function test_a_future_weekday_override_is_shared_by_booking_availability_and_maintenance(): void
    {
        $this->lounge();
        $admin = $this->member('seoyeon');
        $this->actingAs($admin)->patchJson(self::URL, $this->timetable(), $this->key())
            ->assertOk()->assertJsonPath('data.changed_days', 1)->assertJsonPath('data.version', 2);
        $later = ['version' => 2] + $this->timetable(closed: 1, date: '2027-01-19');
        $this->patchJson(self::URL, $later, $this->key())->assertOk();
        $this->getJson(self::URL)->assertJsonCount(2, 'data.upcoming_hours')->assertJsonPath('data.history.0.effective_on', '2027-01-19');
        $this->getJson('/api/v1/floors/1')->assertJsonPath('data.calendar.2027-01-11.opens', '09:00:00')
            ->assertJsonPath('data.calendar.2027-01-12.opens', '10:30:00')->assertJsonPath('data.calendar.2027-01-19.closed', 1);
        $this->postJson('/api/v1/admin/blocks', $this->payload() + ['reason' => '수리'], $this->key())->assertUnprocessable();
        $this->actingAs($this->member())->getJson('/api/v1/availability?'.http_build_query(['floor_id' => 1] + $this->payload()))
            ->assertUnprocessable();
        $this->postJson('/api/v1/bookings', $this->payload(), $this->key())->assertUnprocessable();
        $this->postJson('/api/v1/bookings', $this->payload(11, '10:30', '11:00'), $this->key())->assertCreated();
        $this->postJson('/api/v1/bookings', $this->payload(11, '11:00', '12:00', '2027-01-19'), $this->key())->assertUnprocessable();
        $this->travelTo(CarbonImmutable::parse('2027-01-12T00:00:00Z'));
        $this->getJson('/api/v1/floors/1')->assertJsonPath('data.opening_hours.1.opens', '10:30:00');
    }

    public function test_past_dates_invalid_times_and_missing_request_keys_are_rejected(): void
    {
        $this->lounge();
        $this->actingAs($this->member('seoyeon'));
        $this->patchJson(self::URL, $this->timetable())->assertUnprocessable()->assertJsonValidationErrors('key');
        foreach ([$this->timetable(date: '2027-01-11'), $this->timetable(day: 8), $this->timetable(start: '09:15'),
            $this->timetable(start: '20:00'), $this->timetable(start: '22:00')] as $row) {
            $this->patchJson(self::URL, $row, $this->key())->assertUnprocessable();
        }
        $this->assertDatabaseEmpty('opening_hour_versions');
        $this->assertDatabaseEmpty('audit_logs');
    }

    public function test_closed_day_reports_both_reservation_and_maintenance_and_never_overwrites_them(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());
        $this->actingAs($this->member('seoyeon'))->postJson('/api/v1/admin/blocks',
            $this->payload(12, '15:00', '17:00') + ['reason' => '점검'], $this->key())->assertCreated();
        $closed = $this->timetable(closed: 1);
        $this->postJson(self::URL.'/preview', $closed)->assertOk()->assertJsonPath('data.blocking_count', 2)
            ->assertJsonPath('data.impacts.0.kind', 'booking')->assertJsonPath('data.impacts.1.kind', 'block');
        $this->patchJson(self::URL, $closed, $this->key())->assertConflict();
        $this->patchJson(self::URL, $this->edit(['active' => false]), $this->key())->assertConflict();
        $this->patchJson(self::URL, $this->edit(['id' => 12, 'active' => false]), $this->key())->assertConflict();
        $this->assertDatabaseCount('slot_claims', 6);
        $this->assertDatabaseEmpty('opening_hour_versions');
        $this->assertDatabaseHas('floors', ['version' => 1]);
    }

    public function test_swapping_codes_and_reopening_an_inactive_desk_preserve_ids(): void
    {
        $this->lounge();
        $admin = $this->member('seoyeon');
        $input = $this->edit(['code' => 'B04', 'active' => false]);
        $input['resources'][] = ['id' => 12, 'code' => 'B03'];
        $input['resources'][] = ['id' => 23, 'capacity' => 5];
        $this->actingAs($admin)->patchJson(self::URL, $input, $this->key())->assertOk()->assertJsonPath('data.changed_spaces', 3);
        $this->getJson(self::URL)->assertJsonCount(24, 'data.resources')->assertJsonPath('data.resources.10.active', false);
        $this->postJson('/api/v1/admin/blocks', $this->payload() + ['reason' => '시설 점검'], $this->key())->assertUnprocessable();
        $this->actingAs($this->member())->getJson('/api/v1/floors/1')->assertJsonCount(23, 'data.resources')
            ->assertJsonPath('data.resources.10.id', 12)->assertJsonPath('data.resources.10.code', 'B03');
        $this->postJson('/api/v1/bookings', $this->payload(), $this->key())->assertUnprocessable();
        $this->postJson('/api/v1/bookings', ['party_size' => 5] + $this->payload(23), $this->key())->assertCreated();
        $this->actingAs($admin)->patchJson(self::URL, $this->edit(['active' => true], 2), $this->key())->assertOk();
        $this->assertDatabaseHas('resources',['id' => 11, 'code' => 'B04', 'active' => true]);
    }

    public function test_active_desk_cannot_be_moved_during_use_but_future_bookings_can_change_location(): void
    {
        $this->lounge();
        $this->reserveAs($this->member());
        $this->travelTo(CarbonImmutable::parse('2027-01-12T01:15:00Z'));
        $this->actingAs($this->member('seoyeon'))->patchJson(self::URL,$this->edit(['x_mm' => 5800]),$this->key())
            ->assertConflict()->assertJsonPath('review.impacts.0.reason','사용 중 이동 불가');
        $this->assertDatabaseHas('resources',['id' => 11, 'x_mm' => 5625]);
    }
}
