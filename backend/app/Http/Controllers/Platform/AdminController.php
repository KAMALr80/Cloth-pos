<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Http\Middleware\AdminOnly;
use App\Models\Platform\Admin;
use App\Models\Platform\Setting;
use App\Models\Platform\Shop;
use App\Models\Platform\SubscriptionPayment;
use App\Services\Subscriptions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminController extends Controller
{
    public function login(Request $r)
    {
        $in = $r->validate(['username' => 'required|string|max:40', 'password' => 'required|string|max:100']);
        $key = 'admin-login:'.strtolower($in['username']);
        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['username' => 'Too many tries. Wait '.RateLimiter::availableIn($key).' seconds.']);
        }
        $admin = Admin::where('username', $in['username'])->first();
        if (! $admin || ! Hash::check($in['password'], $admin->password)) {
            RateLimiter::hit($key, 300);
            throw ValidationException::withMessages(['username' => 'Wrong username or password.']);
        }
        RateLimiter::clear($key);
        DB::table('admin_sessions')->where('expires_at', '<', now())->delete();
        $token = Str::random(64);
        DB::table('admin_sessions')->insert(['token_hash' => hash('sha256', $token), 'admin_id' => $admin->id, 'expires_at' => now()->addDays(7)]);

        return response()->json($this->profile($admin))
            ->cookie(AdminOnly::COOKIE, $token, 7 * 24 * 60, '/', null, (bool) config('session.secure'), true, false, 'lax');
    }

    private function profile(Admin $admin): array
    {
        return ['admin' => $admin, 'settings' => Setting::all(), 'features' => Shop::FEATURES, 'waiting' => SubscriptionPayment::where('status', 'pending')->count()];
    }

    public function me(Request $r)
    {
        return response()->json($this->profile($r->attributes->get('admin')));
    }

    public function logout(Request $r)
    {
        DB::table('admin_sessions')->where('token_hash', hash('sha256', (string) $r->cookie(AdminOnly::COOKIE)))->delete();

        return response()->json(['ok' => true])->withoutCookie(AdminOnly::COOKIE);
    }

    public function password(Request $r)
    {
        $in = $r->validate(['current' => 'required|string', 'password' => 'required|string|min:8|max:100']);
        $admin = $r->attributes->get('admin');
        if (! Hash::check($in['current'], $admin->password)) {
            throw ValidationException::withMessages(['current' => 'The current password is wrong.']);
        }
        $admin->update(['password' => $in['password']]);
        DB::table('admin_sessions')->where('admin_id', $admin->id)->where('token_hash', '!=', hash('sha256', (string) $r->cookie(AdminOnly::COOKIE)))->delete();

        return response()->json(['ok' => true]);
    }

    public function overview()
    {
        $shops = Shop::orderBy('expires_on')->get();
        $states = $shops->countBy(fn ($s) => $s->state());
        $soon = $shops->filter(fn ($s) => ! $s->is_blocked && $s->expires_on && $s->daysLeft() <= 7 && $s->daysLeft() >= -15)
            ->map(fn ($s) => $s->only('id', 'name', 'owner_name', 'phone', 'plan_name', 'expires_on') + ['days_left' => $s->daysLeft(), 'state' => $s->state()])->values();
        $paid = fn () => SubscriptionPayment::where('status', 'approved');

        return response()->json([
            'this_month' => (float) $paid()->where('decided_at', '>=', now()->startOfMonth())->sum('amount'),
            'last_month' => (float) $paid()->whereBetween('decided_at', [now()->subMonthNoOverflow()->startOfMonth(), now()->subMonthNoOverflow()->endOfMonth()])->sum('amount'),
            'months' => $paid()->where('decided_at', '>=', now()->subMonthsNoOverflow(11)->startOfMonth())->groupBy('month')->orderBy('month')
                ->get([DB::raw("date_format(decided_at, '%Y-%m') as month"), DB::raw('sum(amount) as total')]),
            'shops' => $shops->count(), 'states' => $states, 'soon' => $soon,
            'waiting' => PaymentController::rows()->where('p.status', 'pending')->orderBy('p.id')->limit(5)->get(),
            'log' => DB::table('platform_log as l')->leftJoin('shops as s', 's.id', 'l.shop_id')->orderByDesc('l.id')->limit(12)->get(['l.id', 'l.action', 'l.detail', 'l.created_at', 's.name as shop']),
        ]);
    }

    public function settings(Request $r)
    {
        $in = $r->validate([
            'brand' => 'sometimes|required|string|max:60', 'phone' => ['nullable', 'regex:/^[6-9]\d{9}$/'], 'upi_id' => ['nullable', 'regex:/^[\w.\-]+@[\w.\-]+$/'], 'upi_name' => 'nullable|string|max:60',
            'pay_note' => 'nullable|string|max:300', 'trial_days' => 'integer|min:0|max:365', 'grace_days' => 'integer|min:0|max:60', 'signup_open' => 'boolean', 'notice' => 'nullable|string|max:200',
        ], ['phone.regex' => 'Enter a 10-digit mobile number.', 'upi_id.regex' => 'A UPI ID looks like name@bank.']);
        Setting::put($in);
        Subscriptions::log($r->attributes->get('admin')->id, null, 'settings');

        return response()->json(Setting::all());
    }

    public function uploadQr(Request $r)
    {
        $r->validate(['image' => 'required|image|mimes:jpg,jpeg,png,webp|max:4096']);
        $this->dropQr();
        $name = Str::random(24).'.'.$r->file('image')->extension();
        $r->file('image')->storeAs('platform', $name, 'local');
        Setting::put(['qr_image' => $name]);
        Subscriptions::log($r->attributes->get('admin')->id, null, 'QR code changed');

        return response()->json(Setting::all());
    }

    public function removeQr(Request $r)
    {
        $this->dropQr();
        Setting::put(['qr_image' => '']);
        Subscriptions::log($r->attributes->get('admin')->id, null, 'QR code removed');

        return response()->json(Setting::all());
    }

    private function dropQr(): void
    {
        if ($old = Setting::get('qr_image')) {
            Storage::disk('local')->delete("platform/$old");
        }
    }

    public function qr(string $file)
    {
        abort_unless($file === Setting::get('qr_image') && Storage::disk('local')->exists("platform/$file"), 404);

        return Storage::disk('local')->response("platform/$file", null, ['Cache-Control' => 'public, max-age=300']);
    }
}
