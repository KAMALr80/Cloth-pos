<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class Settings
{
    public const DEFAULTS = [
        'shop_name' => 'My Cloth Store',
        'tagline' => '',
        'address' => '',
        'phone' => '',
        'gstin' => '',
        'gst_enabled' => true,
        'gst_low' => 5,          // apparel slab, per piece
        'gst_high' => 18,
        'gst_threshold' => 2500, // price per piece without GST
        'upi_id' => '',
        'invoice_prefix' => 'INV',
        'receipt_width' => '80',
        'receipt_footer' => 'Thank you! Please visit again.',
        'return_days' => 7,
        'round_off' => true,
        'allow_negative_stock' => false,
        'cashier_max_discount' => 10,
        'points_per_100' => 1,
        'point_value' => 1,
        'min_redeem_points' => 50,
        'default_credit_limit' => 5000,
    ];

    public static function all(): array
    {
        $out = self::DEFAULTS;
        foreach (DB::table('settings')->pluck('value', 'key') as $key => $value) {
            if (array_key_exists($key, $out)) {
                $out[$key] = json_decode($value, true);
            }
        }

        return $out;
    }

    public static function get(string $key): mixed
    {
        return self::all()[$key];
    }

    public static function put(array $values): void
    {
        foreach (array_intersect_key($values, self::DEFAULTS) as $key => $value) {
            $value = match (gettype(self::DEFAULTS[$key])) {
                'boolean' => (bool) $value,
                'integer' => $value + 0,
                default => (string) $value,
            };
            DB::table('settings')->updateOrInsert(['key' => $key], ['value' => json_encode($value, JSON_UNESCAPED_UNICODE)]);
        }
    }
}
