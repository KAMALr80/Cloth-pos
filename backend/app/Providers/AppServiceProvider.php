<?php

namespace App\Providers;

use Illuminate\Http\Request;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public const COOKIE = 'thaan_token';

    public function boot(): void
    {
        // The login token lives in an httpOnly cookie, so page scripts can never read it.
        Sanctum::getAccessTokenFromRequestUsing(fn (Request $r) => $r->bearerToken() ?? $r->cookie(self::COOKIE));
    }
}
