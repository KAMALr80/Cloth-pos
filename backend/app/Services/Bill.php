<?php

namespace App\Services;

/**
 * The one place a bill is worked out. All money is in whole paise.
 * frontend/src/lib/bill.ts is the same arithmetic for the screen; the API rejects a bill whose total differs.
 */
class Bill
{
    public static function round(float $x): int
    {
        return (int) floor($x + 0.5);
    }

    public static function paise(mixed $rupees): int
    {
        return self::round((float) $rupees * 100);
    }

    /**
     * @param  array  $lines  [price, qty, disc_type (pct|amt), disc_value, tax_mode, tax_rate, unit]
     * @param  array  $o  [disc_type, disc_value, coupon (paise callback or int), points, point_value, settings]
     */
    public static function compute(array $lines, array $o): array
    {
        $s = $o['settings'];
        $rows = [];
        $gross = $sub = 0;
        foreach ($lines as $l) {
            $g = self::round(self::paise($l['price']) * (float) $l['qty']);
            $v = (float) ($l['disc_value'] ?? 0);
            $d = min($g, max(0, ($l['disc_type'] ?? 'amt') === 'pct' ? self::round($g * min($v, 100) / 100) : self::paise($v)));
            $rows[] = ['gross' => $g, 'discount' => $d, 'net' => $g - $d] + $l;
            $gross += $g;
            $sub += $g - $d;
        }

        $v = (float) ($o['disc_value'] ?? 0);
        $bill = min($sub, max(0, ($o['disc_type'] ?? 'amt') === 'pct' ? self::round($sub * min($v, 100) / 100) : self::paise($v)));

        $coupon = 0;
        if ($c = $o['coupon'] ?? null) {
            $base = $sub - $bill;
            $coupon = $c['type'] === 'pct' ? self::round($base * (float) $c['value'] / 100) : self::paise($c['value']);
            if (($c['max_discount'] ?? null) !== null) {
                $coupon = min($coupon, self::paise($c['max_discount']));
            }
            $coupon = min($base, $coupon);
        }

        $pointPaise = max(1, self::paise($o['point_value'] ?? 1));
        $points = min((int) ($o['points'] ?? 0), intdiv($sub - $bill - $coupon, $pointPaise));
        $pointsOff = $points * $pointPaise;

        // Spread everything taken off the whole bill over the lines, so GST is right for each one.
        $off = $bill + $coupon + $pointsOff;
        $cum = $given = 0;
        $taxable = $tax = $final = 0;
        foreach ($rows as &$r) {
            $cum += $r['net'];
            $upto = $sub > 0 ? self::round($off * $cum / $sub) : 0;
            $r['share'] = $upto - $given;
            $given = $upto;
            $r['total'] = $r['net'] - $r['share'];
            $r['rate'] = self::rate($r, $s);
            $r['taxable'] = self::round($r['total'] * 100 / (100 + $r['rate']));
            $r['tax'] = $r['total'] - $r['taxable'];
            $taxable += $r['taxable'];
            $tax += $r['tax'];
            $final += $r['total'];
        }
        unset($r);

        $total = $s['round_off'] ? self::round($final / 100) * 100 : $final;
        $cgst = self::round($tax / 2);

        return [
            'rows' => $rows, 'gross' => $gross, 'line_discount' => $gross - $sub, 'bill_discount' => $bill,
            'coupon_discount' => $coupon, 'points' => $points, 'points_discount' => $pointsOff,
            'taxable' => $taxable, 'cgst' => $cgst, 'sgst' => $tax - $cgst,
            'round_off' => $total - $final, 'total' => $total,
        ];
    }

    /** Clothes: low slab when one piece costs up to the threshold before GST, else high slab. Others: fixed rate. */
    private static function rate(array $r, array $s): float
    {
        if (! $s['gst_enabled']) {
            return 0;
        }
        if ($r['tax_mode'] !== 'apparel') {
            return (float) $r['tax_rate'];
        }
        $perPiece = $r['total'] / (float) $r['qty'] / (1 + $s['gst_low'] / 100);

        return (float) ($perPiece <= $s['gst_threshold'] * 100 + 0.5 ? $s['gst_low'] : $s['gst_high']);
    }
}
