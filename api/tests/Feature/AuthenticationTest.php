<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_receives_401_for_floor_and_private_data(): void
    {
        $this->getJson('/api/v1/floors/1')->assertUnauthorized();
        $this->getJson('/api/v1/me/bookings')->assertUnauthorized();
        $this->postJson('/api/v1/bookings')->assertUnauthorized();
        $this->getJson('/api/v1/admin/bookings')->assertUnauthorized();
        $this->getJson('/api/v1/session')->assertExactJson(['data' => null]);
    }

    public static function accounts(): array
    {
        return ['member' => ['minji', 'member'], 'second member' => ['hyunwoo', 'member'], 'operator' => ['seoyeon', 'operator']];
    }

    #[DataProvider('accounts')]
    public function test_login_uses_database_role_and_logout_ends_session(string $name, string $role): void
    {
        $this->lounge();
        $email = $name.'@spaceflow.test';

        $response = $this->postJson('/login', ['email' => $email, 'password' => 'SpaceFlow!24', 'role' => 'operator']);

        $response->assertOk()->assertJsonPath('data.role', $role)->assertJsonMissingPath('data.password');
        $this->assertAuthenticatedAs($this->member($name));
        $this->postJson('/logout')->assertNoContent();
        $this->assertGuest();
    }

    public function test_incorrect_password_returns_422_and_no_session(): void
    {
        $this->lounge();

        $this->postJson('/login', ['email' => 'minji@spaceflow.test', 'password' => 'incorrect'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest();
    }

    public function test_profile_login_is_allowlisted_and_malformed_inputs_stay_unauthenticated(): void
    {
        $this->lounge();
        $this->postJson('/login', ['profile' => ['minji']])->assertUnprocessable()->assertJsonValidationErrors('profile');
        $this->postJson('/login', ['profile' => 'sample-1'])->assertUnprocessable();
        $this->postJson('/login', ['email' => [], 'password' => '1234'])->assertUnprocessable();
        $this->assertGuest();
        $this->postJson('/login', ['profile' => 'minji', 'role' => 'operator'])->assertOk()->assertJsonPath('data.role', 'member');
        $this->assertAuthenticatedAs($this->member());
    }
}
