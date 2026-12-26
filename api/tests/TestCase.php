<?php

namespace Tests;

use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\LoungeSeeder;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use LogicException;

abstract class TestCase extends BaseTestCase
{
    public function createApplication(): Application
    {
        $app = parent::createApplication();
        if (! $app->environment('testing') || config('database.default') !== 'mysql' || config('database.connections.mysql.database') !== 'spaceflow_test') {
            throw new LogicException('Refusing to run database tests outside spaceflow_test.');
        }

        return $app;
    }

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->travelTo(CarbonImmutable::parse('2027-01-11T09:10:00+09:00')->utc());
    }

    protected function member(string $handle = 'minji'): User
    {
        return User::where('email', $handle.'@spaceflow.test')->firstOrFail();
    }

    protected function lounge(): void
    {
        $this->seed(LoungeSeeder::class);
    }

    protected function key(): array
    {
        return ['Idempotency-Key' => (string) Str::uuid()];
    }

    protected function payload(int $resource = 11, string $start = '10:00', string $end = '11:00', string $date = '2027-01-12'): array
    {
        return ['resource_id' => $resource, 'party_size' => 1,
            'starts_at' => $date.'T'.$start.':00+09:00', 'ends_at' => $date.'T'.$end.':00+09:00'];
    }

    protected function reserveAs(User $user, int $resource = 11): array
    {
        return $this->actingAs($user)->postJson('/api/v1/bookings', $this->payload($resource), $this->key())
            ->assertCreated()->json('data');
    }
}
