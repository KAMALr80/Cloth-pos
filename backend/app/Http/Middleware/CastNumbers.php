<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** MySQL DECIMAL and SUM() arrive in PHP as strings; the web app gets them as JSON numbers. */
class CastNumbers
{
    private const KEYS = [
        'mrp', 'price', 'cost', 'stock', 'reorder_level', 'balance', 'due', 'credit_limit', 'qty', 'amount', 'total', 'gross',
        'line_discount', 'bill_discount', 'coupon_discount', 'points_discount', 'taxable', 'cgst', 'sgst', 'round_off', 'paid',
        'tendered', 'change_given', 'refunded', 'refund', 'due_adjusted', 'discount', 'bill_share', 'tax_rate', 'tax',
        'returned_qty', 'returned_amount', 'subtotal', 'charge', 'opening_cash', 'expected_cash', 'counted_cash', 'min_bill',
        'max_discount', 'commission_pct', 'commission', 'min_price', 'max_price', 'min_mrp', 'profit', 'bills', 'value',
        'sold', 'returned', 'stock_value', 'retail_value', 'revenue', 'orders', 'spent', 'hour', 'pieces',
    ];

    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        if ($response instanceof JsonResponse) {
            $response->setData($this->walk($response->getData(true)));
        }

        return $response;
    }

    private function walk(mixed $data): mixed
    {
        if (! is_array($data)) {
            return $data;
        }
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = $this->walk($value);
            } elseif (is_string($value) && is_string($key) && is_numeric($value) && in_array($key, self::KEYS, true)) {
                $data[$key] = (float) $value;
            }
        }

        return $data;
    }
}
