<?php

namespace App\Services;

use App\Models\Platform\Shop;
use App\Models\Platform\SubscriptionPayment;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Subscriptions
{
    public static function ref(int $id): string
    {
        return sprintf('SUB%05d', $id);
    }

    /**
     * The admin has seen the money. Days are added after the days already paid for, so paying early loses nothing.
     *
     * @param  array  $in  days, features, max_staff, max_products, amount?
     */
    public static function approve(int $paymentId, array $in, int $adminId): SubscriptionPayment
    {
        return DB::connection('mysql')->transaction(function () use ($paymentId, $in, $adminId) {
            $p = SubscriptionPayment::lockForUpdate()->findOrFail($paymentId);
            if ($p->status !== 'pending') {
                throw ValidationException::withMessages(['status' => 'This payment has already been answered.']);
            }
            $shop = Shop::lockForUpdate()->findOrFail($p->shop_id);
            self::extend($shop, $in, $p->plan_id, $p->plan_name);
            $p->update(['status' => 'approved', 'amount' => $in['amount'] ?? $p->amount, 'days' => $in['days'], 'valid_until' => $shop->expires_on, 'admin_id' => $adminId, 'decided_at' => now(), 'reason' => null]);
            self::log($adminId, $shop->id, 'payment approved', "{$p->ref}, ₹".(float) $p->amount.", {$in['days']} days, until {$shop->expires_on}");

            return $p;
        });
    }

    public static function extend(Shop $shop, array $in, ?int $planId, ?string $planName): void
    {
        $from = $shop->expires_on && $shop->daysLeft() >= 0 ? $shop->expires_on : today()->toDateString();
        $shop->update([
            'plan_id' => $planId, 'plan_name' => $planName, 'is_trial' => false, 'expires_on' => date('Y-m-d', strtotime("$from +{$in['days']} days")),
            'features' => array_values($in['features']), 'max_staff' => $in['max_staff'] ?? null, 'max_products' => $in['max_products'] ?? null,
        ]);
    }

    public static function log(?int $adminId, ?int $shopId, string $action, ?string $detail = null): void
    {
        DB::connection('mysql')->table('platform_log')->insert(['admin_id' => $adminId, 'shop_id' => $shopId, 'action' => $action, 'detail' => $detail ? mb_substr($detail, 0, 250) : null, 'created_at' => now()]);
    }
}
