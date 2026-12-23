<?php

namespace App\Models\Platform;

use Illuminate\Support\Facades\DB;

/** Settings of the software seller, not of a shop. */
class Setting
{
    public const DEFAULTS = [
        'brand' => 'Thaan POS',
        'phone' => '',       // shops call and WhatsApp this number
        'upi_id' => '',      // makes a QR code with the exact amount
        'upi_name' => '',
        'qr_image' => '',    // or the admin's own QR picture
        'pay_note' => '',
        'trial_days' => 7,   // 0 = a new shop waits for approval
        'grace_days' => 3,
        'signup_open' => true,
        'notice' => '',      // one line shown to every shop
    ];

    public static function all(): array
    {
        $out = self::DEFAULTS;
        foreach (DB::connection('mysql')->table('platform_settings')->pluck('value', 'key') as $k => $v) {
            if (array_key_exists($k, $out)) {
                $out[$k] = json_decode($v, true);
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
        foreach (array_intersect_key($values, self::DEFAULTS) as $k => $v) {
            $v = match (gettype(self::DEFAULTS[$k])) {
                'boolean' => (bool) $v,
                'integer' => (int) $v,
                default => (string) $v,
            };
            DB::connection('mysql')->table('platform_settings')->updateOrInsert(['key' => $k], ['value' => json_encode($v, JSON_UNESCAPED_UNICODE)]);
        }
    }
}
