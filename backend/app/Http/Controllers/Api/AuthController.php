<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Shift;
use App\Models\User;
use App\Providers\AppServiceProvider;
use App\Services\Demo;
use App\Services\Ledger;
use App\Services\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function boot()
    {
        return response()->json(['setup' => ! User::exists(), 'shop_name' => Settings::get('shop_name')]);
    }

    /** First start: make the owner's login. Works only while there are no users. */
    public function setup(Request $r)
    {
        $in = $r->validate([
            'shop_name' => 'required|string|max:80', 'name' => 'required|string|max:80',
            'username' => 'required|alpha_dash|max:40', 'password' => 'required|string|min:6|max:100', 'demo' => 'boolean',
        ]);
        abort_if(User::exists(), 403, 'This shop is already set up.');
        $user = DB::transaction(function () use ($in) {
            $user = Demo::owner($in['username'], $in['password'], $in['name']);
            if ($in['demo'] ?? false) {
                Demo::fill();
            }
            Settings::put(['shop_name' => $in['shop_name']]);

            return $user;
        });

        return $this->enter($user);
    }

    public function login(Request $r)
    {
        $in = $r->validate(['username' => 'required|string|max:40', 'password' => 'required|string|max:100']);
        $key = 'login:'.strtolower($in['username']);
        if (RateLimiter::tooManyAttempts($key, 8)) {
            throw ValidationException::withMessages(['username' => 'Too many tries. Wait '.RateLimiter::availableIn($key).' seconds.']);
        }
        $user = User::where('username', $in['username'])->first();
        if (! $user || ! Hash::check($in['password'], $user->password) || ! $user->is_active) {
            RateLimiter::hit($key, 60);
            throw ValidationException::withMessages(['username' => 'Wrong username or password.']);
        }
        RateLimiter::clear($key);

        return $this->enter($user);
    }

    private function enter(User $user)
    {
        $token = $user->createToken('web', ['*'], now()->addDays(14))->plainTextToken;

        return response()->json($this->profile($user))
            ->cookie(AppServiceProvider::COOKIE, $token, 14 * 24 * 60, '/', null, (bool) config('session.secure'), true, false, 'lax');
    }

    private function profile(User $user): array
    {
        return ['user' => $user, 'settings' => Settings::all(), 'shift' => Shift::openFor($user->id)];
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
