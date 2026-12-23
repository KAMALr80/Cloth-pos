<?php

namespace App\Http\Middleware;

use App\Models\Platform\Shop;
use App\Providers\AppServiceProvider;
use App\Services\Tenancy;
use Closure;
use Illuminate\Http\Request;

/**
 * Opens the database of the shop named in the login cookie ("shop id:token"). The token is then checked inside that
 * database, so changing the shop in the cookie only leads to a place where the token does not exist.
 */
class InShop
{
    public function handle(Request $request, Closure $next)
    {
        [$id, $token] = array_pad(explode(':', (string) $request->cookie(AppServiceProvider::COOKIE), 2), 2, '');
        $shop = ctype_digit($id) && $token !== '' ? Shop::find((int) $id) : null;
        if (! $shop) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }
        Tenancy::use($shop);
        if (! $shop->last_seen_at || now()->diffInMinutes($shop->last_seen_at, true) > 10) {
            $shop->timestamps = false;
            $shop->update(['last_seen_at' => now()]);
            $shop->timestamps = true;
        }

        return $next($request);
    }
}
