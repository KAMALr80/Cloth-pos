<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Platform\Plan;
use App\Models\Platform\Setting;
use App\Models\Platform\Shop;
use App\Models\Platform\SubscriptionPayment;
use App\Models\User;
use App\Services\Subscriptions;
use App\Services\Tenancy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ShopController extends Controller
{
    private function row(Shop $s): array
    {
        return $s->toArray() + ['state' => $s->state(), 'days_left' => $s->daysLeft()];
    }

    public function index(Request $r)
    {
        $q = Shop::query();
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('name', 'like', "%$t%")->orWhere('owner_name', 'like', "%$t%")->orWhere('phone', 'like', "%$t%")->orWhere('code', 'like', "%$t%"));
        }
        $grace = today()->subDays(Setting::get('grace_days'))->toDateString();
        $now = today()->toDateString();
        match ($r->filter) {
            'active' => $q->where('is_blocked', false)->where('is_trial', false)->where('expires_on', '>=', $grace),
            'trial' => $q->where('is_blocked', false)->where('is_trial', true)->where('expires_on', '>=', $now),
            'expired' => $q->where('is_blocked', false)->where(fn ($w) => $w->where(fn ($x) => $x->where('is_trial', true)->where('expires_on', '<', $now))->orWhere(fn ($x) => $x->where('is_trial', false)->where('expires_on', '<', $grace))),
            'pending' => $q->where('is_blocked', false)->whereNull('expires_on'),
            'blocked' => $q->where('is_blocked', true),
            default => null,
        };

        return response()->json($q->orderByDesc('id')->paginate(40)->through(fn ($s) => $this->row($s)));
    }

    /** The admin adds a shop for somebody who called. */
    public function store(Request $r)
    {
        $in = $r->validate([
            'shop_name' => 'required|string|max:80', 'name' => 'required|string|max:80', 'phone' => ['required', 'regex:/^[6-9]\d{9}$/', Rule::unique(Shop::class)], 'city' => 'nullable|string|max:60',
            'username' => 'required|alpha_dash|max:40', 'password' => 'required|string|min:6|max:100', 'trial_days' => 'required|integer|min:0|max:365',
        ], ['phone.regex' => 'Enter a 10-digit mobile number.', 'phone.unique' => 'A shop with this mobile number already exists.']);
        $shop = Tenancy::create($in, $in['trial_days']);
        Subscriptions::log($r->attributes->get('admin')->id, $shop->id, 'new shop', "{$shop->name}, {$shop->phone}");

        return response()->json($this->row($shop), 201);
    }

    /** Only counts are read from the shop's database. Its sales figures and customers stay private. */
    public function show(int $id)
    {
        $s = Shop::findOrFail($id);
        $usage = Tenancy::within($s, fn () => [
            'staff' => DB::table('users')->where('is_active', true)->count(), 'products' => DB::table('products')->where('is_active', true)->count(),
            'bills_30' => DB::table('sales')->where('created_at', '>=', now()->subDays(30))->count(), 'bills' => DB::table('sales')->count(),
            'owners' => User::where('role', 'owner')->where('is_active', true)->pluck('username'),
        ]);

        return response()->json($this->row($s) + [
            'usage' => $usage, 'payments' => $s->payments()->latest('id')->limit(50)->get(),
            'log' => DB::table('platform_log')->where('shop_id', $id)->orderByDesc('id')->limit(30)->get(),
        ]);
    }

    public function update(Request $r, int $id)
    {
        $s = Shop::findOrFail($id);
        $in = $r->validate([
            'expires_on' => 'sometimes|nullable|date', 'features' => 'sometimes|array', 'features.*' => Rule::in(Shop::FEATURES), 'max_staff' => 'sometimes|nullable|integer|min:1', 'max_products' => 'sometimes|nullable|integer|min:1',
            'is_blocked' => 'sometimes|boolean', 'block_reason' => 'nullable|string|max:200', 'admin_note' => 'sometimes|nullable|string|max:2000',
        ]);
        $s->fill($in);
        if (! $s->is_blocked) {
            $s->block_reason = null;
        }
        $changed = array_keys($s->getDirty());
        $s->save();
        if ($changed) {
            $what = in_array('is_blocked', $changed, true) ? ($s->is_blocked ? 'shop stopped' : 'shop started again') : 'permissions changed';
            Subscriptions::log($r->attributes->get('admin')->id, $id, $what, in_array('is_blocked', $changed, true) ? $s->block_reason : null);
        }

        return response()->json($this->row($s));
    }

    /** Start or extend without a request from the shop: paid in cash, or a gift. */
    public function grant(Request $r, int $id)
    {
        $terms = PaymentController::terms($r);
        $more = $r->validate(['plan_id' => 'required|integer', 'method' => 'required|in:cash,upi,bank,free', 'utr' => 'nullable|string|max:40']);
        $plan = Plan::findOrFail($more['plan_id']);
        $admin = $r->attributes->get('admin')->id;
        $amount = $more['method'] === 'free' ? 0 : ($terms['amount'] ?? $plan->price);
        $p = SubscriptionPayment::create([
            'ref' => Str::random(20), 'shop_id' => Shop::findOrFail($id)->id, 'plan_id' => $plan->id, 'plan_name' => $plan->name, 'amount' => $amount, 'method' => $more['method'], 'utr' => $more['utr'] ?? null,
        ]);
        $p->update(['ref' => Subscriptions::ref($p->id)]);

        return response()->json(Subscriptions::approve($p->id, ['amount' => $amount] + $terms, $admin));
    }

    /** The owner forgot the password and called. */
    public function password(Request $r, int $id)
    {
        $in = $r->validate(['username' => 'required|string', 'password' => 'required|string|min:6|max:100']);
        $s = Shop::findOrFail($id);
        Tenancy::within($s, function () use ($in) {
            $u = User::where('role', 'owner')->where('username', $in['username'])->firstOrFail();
            $u->update(['password' => $in['password']]);
            $u->tokens()->delete();
        });
        Subscriptions::log($r->attributes->get('admin')->id, $id, 'owner password changed', $in['username']);

        return response()->json(['ok' => true]);
    }
}
