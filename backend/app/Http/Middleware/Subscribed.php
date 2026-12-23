<?php

namespace App\Http\Middleware;

use App\Services\Tenancy;
use Closure;
use Illuminate\Http\Request;

/** ->middleware('subscribed') : the shop may work. ->middleware('subscribed:reports') : and has this feature. */
class Subscribed
{
    public function handle(Request $request, Closure $next, ?string $feature = null)
    {
        $shop = Tenancy::shop();
        $state = $shop->state();
        $no = fn (string $message, string $code) => response()->json(['message' => $message, 'code' => $code], 402);

        if ($state === 'blocked') {
            return $no('This shop has been stopped. Please call support.', 'blocked');
        }
        if ($state === 'pending') {
            return $no('The subscription has not started yet.', 'pending');
        }
        if ($feature && ! $shop->allows($feature)) {
            return $no('Your plan does not include this.', 'feature');
        }
        // After the last day the shop can still see and print everything, and close an open register.
        if ($state === 'expired' && ! $request->isMethod('GET') && ! $request->is('api/shift/close')) {
            return $no('Your subscription has ended. Renew it to keep working.', 'expired');
        }

        return $next($request);
    }
}
