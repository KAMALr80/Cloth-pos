<?php

namespace App\Http\Middleware;

use App\Models\Platform\Admin;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminOnly
{
    public const COOKIE = 'thaan_admin';

    public function handle(Request $request, Closure $next)
    {
        $token = (string) $request->cookie(self::COOKIE);
        $id = $token === '' ? null : DB::table('admin_sessions')->where('token_hash', hash('sha256', $token))->where('expires_at', '>', now())->value('admin_id');
        $admin = $id ? Admin::find($id) : null;
        if (! $admin) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }
        $request->attributes->set('admin', $admin);

        return $next($request);
    }
}
