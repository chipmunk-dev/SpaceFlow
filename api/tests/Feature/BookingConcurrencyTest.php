<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;
use Throwable;

class BookingConcurrencyTest extends TestCase
{
    // Workers must see committed fixtures, never a parent test transaction.
    use DatabaseMigrations;

    public function test_twenty_members_contend_for_b03_over_twenty_rounds(): void
    {
        $this->lounge();
        $members = User::factory()->count(20)->create(['role' => 'member']);
        $requests = $members->map(fn (User $user): array => [$user->id, 11])->all();

        $rounds = $this->race($requests, 20);

        foreach ($rounds as $i => $results) {
            $this->assertSame(1, count(array_keys($results, '201', true)), 'Round '.($i + 1).' '.json_encode($results));
            $this->assertSame(19, count(array_keys($results, '409:RESOURCE_BUSY', true)));
            $date = $this->day($i)->toDateString();
            $this->assertSame(1, DB::table('bookings')->where('resource_id', 11)->where('starts_at', $date.' 01:00:00')->count());
            $this->assertSame(2, DB::table('slot_claims')->where('resource_id', 11)
                ->whereIn('slot_start', [$date.' 01:00:00', $date.' 01:30:00'])->count());
        }
        $this->assertDatabaseCount('bookings', 20);
        $this->assertDatabaseCount('slot_claims', 40);
        // The clock advances a day each round. Repeat winners replace their expired key.
        $this->assertEqualsCanonicalizing(
            DB::table('bookings')->distinct()->pluck('user_id')->all(),
            DB::table('request_keys')->pluck('actor_id')->all()
        );
        $this->assertDatabaseCount('audit_logs', 20);
    }

    public function test_parallel_bookings_for_one_person_can_only_occupy_one_space(): void
    {
        $this->lounge();
        $member = $this->member()->id;
        $rounds = $this->race([[$member, 11], [$member, 12]], 3);

        foreach ($rounds as $results) {
            $this->assertEqualsCanonicalizing(['201', '409:MEMBER_BUSY'], $results);
        }
        $this->assertDatabaseCount('bookings', 3);
        $this->assertDatabaseCount('slot_claims', 6);
    }

    public function test_member_and_operator_cannot_both_claim_one_time_slot(): void
    {
        $this->lounge();
        $rounds = $this->race([[$this->member()->id, 11], [$this->member('seoyeon')->id, 11]], 3);

        foreach ($rounds as $results) {
            $this->assertTrue(in_array($results, [['201', '409:RESOURCE_BUSY'], ['409:RESOURCE_BLOCKED', '201']], true), json_encode($results));
        }
        $this->assertSame(3, DB::table('bookings')->count() + DB::table('blocks')->count());
        $this->assertDatabaseCount('slot_claims', 6);
    }

    public function test_a_booking_and_disabling_the_same_desk_are_serialised(): void
    {
        $this->lounge();
        [$results] = $this->race([[$this->member()->id, 11], [$this->member('seoyeon')->id, 11, 'disable']], 1);

        $this->assertTrue(in_array($results, [['201', '409:FLOOR_CONFLICT'], ['422', '200']], true), json_encode($results));
        $booked = $results[0] === '201';
        $this->assertDatabaseHas('resources', ['id' => 11, 'active' => $booked]);
        $this->assertDatabaseHas('floors', ['id' => 1, 'version' => $booked ? 1 : 2]);
        $this->assertDatabaseCount('bookings', $booked ? 1 : 0);
        $this->assertDatabaseCount('slot_claims', $booked ? 2 : 0);
        $this->assertDatabaseCount('audit_logs', 1);
        $this->assertDatabaseCount('request_keys', 1);
    }

    public function test_parallel_edits_of_the_same_floor_version_do_not_overwrite_changes(): void
    {
        $this->lounge();
        $admin = $this->member('seoyeon')->id;
        [$results] = $this->race([[$admin, 11, 'disable'], [$admin, 12, 'disable']], 1);
        $this->assertEqualsCanonicalizing(['200', '409:STALE_VERSION'], $results);
        $this->assertDatabaseHas('floors', ['id' => 1, 'version' => 2]);
        $this->assertSame(1, DB::table('resources')->where('active', false)->count());
        $this->assertDatabaseHas('resources', ['id' => $results[0] === '200' ? 11 : 12, 'active' => false]);
        $this->assertDatabaseCount('audit_logs', 1);
        $this->assertDatabaseCount('request_keys', 1);
    }

    private function day(int $round): CarbonImmutable
    {
        return CarbonImmutable::parse('2027-01-12T09:00:00+09:00')->addDays($round);
    }

    /**
     * Each process sends Laravel JSON requests with a dedicated MySQL connection.
     * A socket barrier prevents the first worker from starting before the last is ready.
     *
     * @param  list<array{0:int,1:int,2?:string}>  $requests
     * @return list<list<string>>
     */
    private function race(array $requests, int $rounds): array
    {
        DB::purge();
        $workers = [];
        $results = [];
        try {
            foreach ($requests as $request) {
                [$member,$resource] = $request;
                [$parent,$child] = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
                $pid = pcntl_fork();
                if ($pid === -1) {
                    throw new RuntimeException('Could not fork test process.');
                }
                if ($pid === 0) {
                    fclose($parent);
                    foreach ($workers as $socket) {
                        fclose($socket);
                    }
                    $this->worker($child, $member, $resource, $request[2] ?? null);
                }
                fclose($child);
                stream_set_timeout($parent, 25);
                $workers[$pid] = $parent;
            }
            $ready = $this->readAll($workers);
            $this->assertCount(count($requests), array_unique($ready), 'Workers must have independent database sessions.');
            foreach ($ready as $connection) {
                $this->assertMatchesRegularExpression('/^mysql:[0-9]+$/', $connection);
            }
            for ($i = 0; $i < $rounds; $i++) {
                foreach ($workers as $socket) {
                    fwrite($socket, $i."\n");
                }
                $results[] = $this->readAll($workers);
            }
        } finally {
            foreach ($workers as $socket) {
                fclose($socket);
            }
            foreach (array_keys($workers) as $pid) {
                pcntl_waitpid($pid, $status);
            }
        }

        return $results;
    }

    /** @param array<int,resource> $workers */
    private function readAll(array $workers): array
    {
        $response = [];
        foreach ($workers as $socket) {
            $line = fgets($socket);
            if ($line === false || str_starts_with($line, 'failure:')) {
                throw new RuntimeException($line ?: 'Worker timed out or exited.');
            }
            $response[] = trim($line);
        }

        return $response;
    }

    /** @param resource $socket */
    private function worker($socket, int $member, int $resource, ?string $action): never
    {
        try {
            $user = User::findOrFail($member);
            $this->actingAs($user);
            fwrite($socket, 'mysql:'.DB::scalar('SELECT CONNECTION_ID()')."\n");
            while (($message = fgets($socket)) !== false) {
                $day = $this->day((int) $message);
                $this->travelTo($day->utc());
                $body = $this->payload($resource, '10:00', '11:00', $day->toDateString());
                $response = match (true) {
                    $action === 'disable' => $this->patchJson('/api/v1/admin/floors/1', [
                        'version' => 1, 'resources' => [['id' => $resource, 'active' => false]],
                    ], $this->key()),
                    $user->isOperator() => $this->postJson('/api/v1/admin/blocks', $body + ['reason' => '시설 점검'], $this->key()),
                    default => $this->postJson('/api/v1/bookings', $body, $this->key()),
                };
                $code = $response->json('code');
                fwrite($socket, $response->status().($code ? ':'.$code : '')."\n");
            }
        } catch (Throwable $e) {
            fwrite($socket, 'failure:'.$e->getMessage()."\n");
        }
        fclose($socket);
        DB::purge();
        exit(0);
    }
}
