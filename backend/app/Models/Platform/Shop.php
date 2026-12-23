<?php

namespace App\Models\Platform;

use App\Models\Base;

class Shop extends Base
{
    protected $connection = 'mysql';

    /** Parts of the software an admin can switch on or off for a shop. Billing, stock and customers are always on. */
    public const FEATURES = ['purchases', 'alterations', 'coupons', 'expenses', 'reports', 'import'];

    protected $casts = ['features' => 'array', 'is_trial' => 'bool', 'is_blocked' => 'bool'];

    public function plan()
    {
        return $this->belongsTo(Plan::class);
    }

    public function payments()
    {
        return $this->hasMany(SubscriptionPayment::class);
    }

    /** Whole days left, 0 on the last day, negative after it. */
    public function daysLeft(): ?int
    {
        return $this->expires_on ? (int) round(today()->diffInDays($this->expires_on, false)) : null;
    }

    /**
     * blocked: stopped by the admin. pending: waits for the first approval. trial, active: works.
     * grace: ended, still works for a few days. expired: everything can be seen, nothing can be added.
     */
    public function state(): string
    {
        $left = $this->daysLeft();

        return match (true) {
            $this->is_blocked => 'blocked',
            $left === null => 'pending',
            $left >= 0 => $this->is_trial ? 'trial' : 'active',
            ! $this->is_trial && $left >= -Setting::get('grace_days') => 'grace',
            default => 'expired',
        };
    }

    public function allows(string $feature): bool
    {
        return in_array($feature, $this->features ?? [], true);
    }

    /** What the shop's own app is told about its subscription. */
    public function summary(): array
    {
        return [
            'code' => $this->code, 'state' => $this->state(), 'plan_name' => $this->plan_name, 'expires_on' => $this->expires_on, 'days_left' => $this->daysLeft(),
            'features' => array_values($this->features ?? []), 'max_staff' => $this->max_staff, 'max_products' => $this->max_products, 'block_reason' => $this->is_blocked ? $this->block_reason : null,
            'waiting' => $this->payments()->where('status', 'pending')->exists(), 'notice' => Setting::get('notice'),
            'support' => ['name' => Setting::get('brand'), 'phone' => Setting::get('phone')],
        ];
    }
}
