<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Platform\Plan;
use App\Models\Platform\Setting;
use App\Models\Platform\SubscriptionPayment;
use App\Models\Product;
use App\Models\User;
use App\Services\Subscriptions;
use App\Services\Tenancy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** The shop's side: see plans, scan the admin's QR code, say "I have paid", wait for the answer. */
class SubscriptionController extends Controller
{
    public function show(Request $r)
    {
        $shop = Tenancy::shop();
        $p = Setting::all();

        return response()->json([
            'subscription' => $shop->summary(),
            'usage' => ['staff' => User::where('is_active', true)->count(), 'products' => Product::where('is_active', true)->count()],
            'plans' => Plan::where('is_active', true)->orderBy('sort')->orderBy('price')->get(),
            'pay' => ['upi_id' => $p['upi_id'], 'upi_name' => $p['upi_name'] ?: $p['brand'], 'qr_image' => $p['qr_image'], 'note' => $p['pay_note']],
            'payments' => $r->user()->hasRole('owner') ? $shop->payments()->latest('id')->limit(30)
                ->get(['id', 'ref', 'plan_name', 'amount', 'utr', 'status', 'days', 'valid_until', 'reason', 'created_at']) : [],
        ]);
    }

    public function pay(Request $r)
    {
        $r->merge(['utr' => strtoupper(preg_replace('/\s+/', '', (string) $r->utr))]);
        $in = $r->validate([
            'plan_id' => 'required|integer', 'utr' => ['required', 'regex:/^[A-Z0-9]{8,30}$/'], 'screenshot' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:4096',
        ], ['utr.required' => 'Enter the UPI reference number from your payment app.', 'utr.regex' => 'The UPI reference number has 12 digits. Copy it from your payment app.']);
        $plan = Plan::where('is_active', true)->find($in['plan_id']) ?? throw ValidationException::withMessages(['plan_id' => 'This plan is no longer offered.']);
        $shop = Tenancy::shop();

        $file = null;
        if ($r->hasFile('screenshot')) {
            $file = Str::random(24).'.'.$r->file('screenshot')->extension();
            $r->file('screenshot')->storeAs('payments', $file, 'local');
        }
        $pay = DB::connection('mysql')->transaction(function () use ($shop, $plan, $in, $file) {
            DB::connection('mysql')->table('shops')->where('id', $shop->id)->lockForUpdate()->first();
            if ($shop->payments()->where('status', 'pending')->exists()) {
                throw ValidationException::withMessages(['utr' => 'One payment is already being checked. Please wait for the answer.']);
            }
            // One bank payment can pay for one subscription only, in any shop.
            if (SubscriptionPayment::where('utr', $in['utr'])->where('status', '!=', 'rejected')->exists()) {
                throw ValidationException::withMessages(['utr' => 'This reference number has already been used.']);
            }
            $pay = SubscriptionPayment::create(['ref' => Str::random(20), 'shop_id' => $shop->id, 'plan_id' => $plan->id, 'plan_name' => $plan->name, 'amount' => $plan->price, 'utr' => $in['utr'], 'screenshot' => $file]);
            $pay->update(['ref' => Subscriptions::ref($pay->id)]);

            return $pay;
        });

        return response()->json($pay, 201);
    }

    /** Typed the wrong number: take it back and send it again. */
    public function cancel(int $id)
    {
        $n = Tenancy::shop()->payments()->where('id', $id)->where('status', 'pending')->delete();
        abort_unless((bool) $n, 422, 'This payment has already been answered.');

        return response()->json(['ok' => true]);
    }
}
