<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::define('operate', fn (User $user): bool => $user->isOperator());

        RateLimiter::for('sign-in', function (Request $request): Limit {
            $account = $request->input('profile', $request->input('email', ''));

            return Limit::perMinute(10)->by($request->ip().'|'.(is_string($account) ? strtolower($account) : 'invalid'));
        });
        RateLimiter::for('writes', fn (Request $request): Limit => Limit::perMinute(30)->by((string) $request->user()->id));
    }
}
