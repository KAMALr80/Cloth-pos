<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/** Running numbers without gaps or repeats, even with several counters billing at once. */
class Counter
{
    public static function next(string $name): int
    {
        // LAST_INSERT_ID(expr) makes this one atomic statement in MySQL.
        DB::statement('INSERT INTO counters (name, value) VALUES (?, LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1)', [$name]);

        return (int) DB::selectOne('SELECT LAST_INSERT_ID() AS v')->v;
    }

    /** Indian financial year, April to March: 26-27 */
    public static function fy(?\DateTimeInterface $on = null): string
    {
        $on ??= now();
        $y = (int) $on->format('Y') - ((int) $on->format('n') < 4 ? 1 : 0);

        return sprintf('%02d-%02d', $y % 100, ($y + 1) % 100);
    }

    /** GST allows at most 16 characters in an invoice number. */
    public static function invoice(?\DateTimeInterface $on = null): string
    {
        $fy = self::fy($on);

        return sprintf('%s/%s/%05d', substr(Settings::get('invoice_prefix'), 0, 4), $fy, self::next("invoice:$fy"));
    }

    public static function doc(string $prefix): string
    {
        return sprintf('%s-%05d', $prefix, self::next(strtolower($prefix)));
    }

    /** In-store EAN-13: codes starting with 2 are reserved for use inside a shop. */
    public static function barcode(): string
    {
        do {
            $base = '20'.str_pad((string) self::next('barcode'), 10, '0', STR_PAD_LEFT);
            $sum = 0;
            foreach (str_split($base) as $i => $d) {
                $sum += (int) $d * ($i % 2 ? 3 : 1);
            }
            $code = $base.((10 - $sum % 10) % 10);
        } while (DB::table('variants')->where('barcode', $code)->exists());

        return $code;
    }
}
