<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Platform\Setting;
use App\Models\Platform\Shop;
use App\Models\Shift;
use App\Models\User;
use App\Providers\AppServiceProvider;
use App\Services\Ledger;
use App\Services\Settings;
use App\Services\Subscriptions;
use App\Services\Tenancy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** For the login page. ?shop=code gives that shop's name. */
    public function boot(Request $r)
    {
        $p = Setting::all();

        return response()->json([
            'brand' => $p['brand'], 'phone' => $p['phone'], 'signup_open' => $p['signup_open'], 'trial_days' => $p['trial_days'],
            'shop_name' => $r->shop ? Shop::where('code', strtolower((string) $r->shop))->value('name') : null,
        ]);
    }

    /** A new shop: its own database, the owner's login and, if the admin allows one, a free trial. */
    public function signup(Request $r)
    {
        abort_unless(Setting::get('signup_open'), 403, 'New shops are added by our team. Please call us.');
        $in = $r->validate([
            'shop_name' => 'required|string|max:80', 'name' => 'required|string|max:80', 'phone' => ['required', 'regex:/^[6-9]\d{9}$/', Rule::unique(Shop::class)],
            'city' => 'nullable|string|max:60', 'username' => 'required|alpha_dash|max:40', 'password' => 'required|string|min:6|max:100', 'demo' => 'boolean',
        ], ['phone.regex' => 'Enter a 10-digit mobile number.', 'phone.unique' => 'A shop with this mobile number already exists. Log in, or call support.']);
        // Each signup makes a database, so a script must not be able to make thousands.
        if (RateLimiter::tooManyAttempts('signup', 30)) {
            abort(429, 'Too many new shops right now. Please try again in an hour.');
        }
        RateLimiter::hit('signup', 3600);
        $shop = Tenancy::create($in);
        Subscriptions::log(null, $shop->id, 'new shop', "{$shop->name}, {$shop->phone}");
        Tenancy::use($shop);

        return $this->enter(User::firstOrFail());
    }

    public function login(Request $r)
    {
        $in = $r->validate(['shop' => 'required|string|max:40', 'username' => 'required|string|max:40', 'password' => 'required|string|max:100']);
        $code = strtolower(trim($in['shop']));
        $key = 'login:'.$code.':'.strtolower($in['username']);
        if (RateLimiter::tooManyAttempts($key, 8)) {
            throw ValidationException::withMessages(['username' => 'Too many tries. Wait '.RateLimiter::availableIn($key).' seconds.']);
        }
        $shop = Shop::where('code', $code)->first();
        if ($shop) {
            Tenancy::use($shop);
        }
        $user = $shop ? User::where('username', $in['username'])->first() : null;
        if (! $user || ! Hash::check($in['password'], $user->password) || ! $user->is_active) {
            RateLimiter::hit($key, 60);
            throw ValidationException::withMessages(['username' => 'Wrong shop code, username or password.']);
        }
        RateLimiter::clear($key);

        return $this->enter($user);
    }

    private function enter(User $user)
    {
        $token = Tenancy::shop()->id.':'.$user->createToken('web', ['*'], now()->addDays(14))->plainTextToken;

        return response()->json($this->profile($user))
            ->cookie(AppServiceProvider::COOKIE, $token, 14 * 24 * 60, '/', null, (bool) config('session.secure'), true, false, 'lax');
    }

    private function profile(User $user): array
    {
        return ['user' => $user, 'settings' => Settings::all(), 'shift' => Shift::openFor($user->id), 'subscription' => Tenancy::shop()->summary()];
    }

    public function me(Request $r)
    {
        return response()->json($this->profile($r->user()));
    }

    public function logout(Request $r)
    {
        $r->user()->currentAccessToken()->delete();

        return response()->json(['ok' => true])->withoutCookie(AppServiceProvider::COOKIE);
    }

    public function password(Request $r)
    {
        $in = $r->validate(['current' => 'required|string', 'password' => 'required|string|min:6|max:100']);
        if (! Hash::check($in['current'], $r->user()->password)) {
            throw ValidationException::withMessages(['current' => 'The current password is wrong.']);
        }
        $r->user()->update(['password' => $in['password']]);
        $r->user()->tokens()->where('id', '!=', $r->user()->currentAccessToken()->id)->delete();

        return response()->json(['ok' => true]);
    }

    public function saveSettings(Request $r)
    {
        $in = $r->validate([
            'shop_name' => 'sometimes|required|string|max:80', 'tagline' => 'nullable|string|max:120', 'address' => 'nullable|string|max:250',
            'phone' => 'nullable|string|max:30', 'gstin' => ['nullable', 'regex:/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/'], 'gst_enabled' => 'boolean',
            'gst_low' => 'numeric|min:0|max:50', 'gst_high' => 'numeric|min:0|max:50', 'gst_threshold' => 'numeric|min:0',
            'upi_id' => ['nullable', 'regex:/^[\w.\-]+@[\w.\-]+$/'], 'invoice_prefix' => 'sometimes|required|alpha_num|max:4', 'receipt_width' => 'in:58,80',
            'receipt_footer' => 'nullable|string|max:250', 'return_days' => 'integer|min:0|max:365', 'round_off' => 'boolean',
            'allow_negative_stock' => 'boolean', 'cashier_max_discount' => 'numeric|min:0|max:100', 'points_per_100' => 'integer|min:0|max:100',
            'point_value' => 'numeric|min:0.01|max:100', 'min_redeem_points' => 'integer|min:0', 'default_credit_limit' => 'numeric|min:0',
        ], ['gstin.regex' => 'This GSTIN is not in the right format.', 'upi_id.regex' => 'A UPI ID looks like name@bank.']);
        Settings::put($in);
        if (isset($in['shop_name'])) {
            Tenancy::shop()->update(['name' => $in['shop_name']]);
        }
        Ledger::audit('settings');

        return response()->json(Settings::all());
    }

    public function users()
    {
        return response()->json(User::orderBy('id')->get());
    }

    public function saveUser(Request $r, ?int $id = null)
    {
        $in = $r->validate([
            'name' => 'required|string|max:80', 'username' => ['required', 'alpha_dash', 'max:40', Rule::unique('users')->ignore($id)],
            'password' => [$id ? 'nullable' : 'required', 'string', 'min:6', 'max:100'], 'role' => 'required|in:owner,manager,cashier',
            'phone' => 'nullable|string|max:20', 'is_active' => 'boolean', 'commission_pct' => 'numeric|min:0|max:100',
        ]);
        if (empty($in['password'])) {
            unset($in['password']);
        }
        $user = $id ? User::findOrFail($id) : new User;
        $max = Tenancy::shop()->max_staff;
        $active = $in['is_active'] ?? true;
        if ($max && $active && ! ($user->exists && $user->is_active) && User::where('is_active', true)->count() >= $max) {
            throw ValidationException::withMessages(['name' => "Your plan allows $max logins. Block one, or choose a bigger plan."]);
        }
        if ($id === $r->user()->id && ($in['role'] !== 'owner' || ! ($in['is_active'] ?? true))) {
            throw ValidationException::withMessages(['role' => 'You cannot remove your own owner access.']);
        }
        $user->fill($in)->save();
        if ($id && $id !== $r->user()->id && (! $user->is_active || isset($in['password']))) {
            $user->tokens()->delete();
        }
        Ledger::audit($id ? 'staff changed' : 'staff added', $user->username);

        return response()->json($user);
    }

    public function audit()
    {
        return response()->json(DB::table('audit_log as a')->leftJoin('users as u', 'u.id', 'a.user_id')
            ->orderByDesc('a.id')->limit(200)->get(['a.*', 'u.name as user']));
    }
}
