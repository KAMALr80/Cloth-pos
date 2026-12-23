<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Shift;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaleService
{
    private static function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }

    public static function coupon(?string $code, bool $lock = false): ?Coupon
    {
        if (! $code) {
            return null;
        }
        $c = Coupon::where('code', strtoupper(trim($code)))->when($lock, fn ($q) => $q->lockForUpdate())->first();
        $today = now()->toDateString();
        if (! $c || ! $c->is_active) {
            self::fail('coupon', 'This coupon code does not exist.');
        }
        if (($c->starts_on && $c->starts_on > $today) || ($c->ends_on && $c->ends_on < $today)) {
            self::fail('coupon', 'This coupon is not valid today.');
        }
        if ($c->usage_limit !== null && $c->used >= $c->usage_limit) {
            self::fail('coupon', 'This coupon has been used up.');
        }

        return $c;
    }

    public static function create(array $in): Sale
    {
        return DB::transaction(function () use ($in) {
            if ($old = Sale::where('client_uuid', $in['client_uuid'])->first()) {
                // Same bill sent again: give back the saved one. Changed since then: it must not vanish silently.
                if (Bill::paise($old->total) !== Bill::paise($in['expected_total']) || abs((float) $old->items()->sum('qty') - array_sum(array_column($in['items'], 'qty'))) > 0.001) {
                    self::fail('saved', 'This bill was already saved.');
                }

                return $old;
            }
            $user = auth()->user();
            $s = Settings::all();
            $shift = Shift::openFor($user->id) ?? self::fail('shift', 'Open your cash register first.');

            // ---- pieces, with today's price from the database
            $variants = Stock::lock(array_column($in['items'], 'variant_id'));
            $lines = $need = [];
            foreach ($in['items'] as $i) {
                $v = $variants[$i['variant_id']] ?? self::fail('items', 'An item on this bill no longer exists.');
                $qty = round((float) $i['qty'], 2);
                if ($v->product->unit === 'pcs' && floor($qty) != $qty) {
                    self::fail('items', "{$v->product->name} is sold by the piece, not in parts.");
                }
                $need[$v->id] = ($need[$v->id] ?? 0) + $qty;
                $price = (float) $v->price;
                if (isset($i['price']) && $user->isSenior()) {
                    $price = round((float) $i['price'], 2);
                }
                $lines[] = [
                    'variant' => $v, 'price' => $price, 'qty' => $qty,
                    'disc_type' => $i['disc_type'] ?? 'amt', 'disc_value' => $i['disc_value'] ?? 0,
                    'tax_mode' => $v->product->tax_mode, 'tax_rate' => $v->product->tax_rate,
                ];
            }

            // ---- customer
            $customer = null;
            if (! empty($in['customer_id'])) {
                $customer = Customer::lockForUpdate()->find($in['customer_id']);
            }

            // ---- totals
            $coupon = self::coupon($in['coupon'] ?? null, true);
            $points = (int) ($in['points'] ?? 0);
            if ($points > 0) {
                if (! $customer) {
                    self::fail('points', 'Add the customer to use points.');
                }
                if ($points > $customer->points) {
                    self::fail('points', "This customer has only {$customer->points} points.");
                }
                if ($points < $s['min_redeem_points']) {
                    self::fail('points', "At least {$s['min_redeem_points']} points are needed to redeem.");
                }
            }
            $b = Bill::compute($lines, [
                'disc_type' => $in['disc_type'] ?? 'amt', 'disc_value' => $in['disc_value'] ?? 0,
                'coupon' => $coupon?->only('type', 'value', 'max_discount'),
                'points' => $points, 'point_value' => $s['point_value'], 'settings' => $s,
            ]);
            if ($coupon && ($b['gross'] - $b['line_discount'] - $b['bill_discount']) < Bill::paise($coupon->min_bill)) {
                self::fail('coupon', 'This coupon needs a bill of at least ₹'.(float) $coupon->min_bill.'.');
            }
            if (! $user->isSenior() && $b['gross'] > 0) {
                $pct = ($b['line_discount'] + $b['bill_discount']) * 100 / $b['gross'];
                if ($pct > $s['cashier_max_discount'] + 0.01) {
                    self::fail('discount', "You can give up to {$s['cashier_max_discount']}% discount. Ask a manager for more.");
                }
            }
            if ($b['total'] !== Bill::paise($in['expected_total'])) {
                self::fail('expected_total', 'A price or setting changed while you were billing. The bill has been refreshed, please check the total.');
            }

            // ---- payments
            $total = $b['total'];
            $cash = $other = 0;
            foreach ($in['payments'] ?? [] as $p) {
                $p['method'] === 'cash' ? $cash += Bill::paise($p['amount']) : $other += Bill::paise($p['amount']);
            }
            if ($other > $total) {
                self::fail('payments', 'Card, UPI and credit note together are more than the bill.');
            }
            $cashKept = min($cash, $total - $other);
            $due = $total - $other - $cashKept;
            if ($due > 0) {
                if (! $customer) {
                    self::fail('payments', 'Add the customer to leave an amount on credit (udhaar).');
                }
                if (Bill::paise($customer->due) + $due > Bill::paise($customer->credit_limit)) {
                    self::fail('payments', "{$customer->name}'s credit limit is ₹".(float) $customer->credit_limit.' and ₹'.(float) $customer->due.' is already due.');
                }
            }

            // ---- save
            $r = fn (int $paise) => $paise / 100;
            $earned = $customer ? (int) floor($total / 10000) * (int) $s['points_per_100'] : 0;
            $sale = Sale::create([
                'client_uuid' => $in['client_uuid'], 'invoice_no' => Counter::invoice(),
                'user_id' => $user->id, 'salesperson_id' => $in['salesperson_id'] ?? null,
                'customer_id' => $customer?->id, 'shift_id' => $shift->id,
                'gross' => $r($b['gross']), 'line_discount' => $r($b['line_discount']), 'bill_discount' => $r($b['bill_discount']),
                'coupon_code' => $coupon?->code, 'coupon_discount' => $r($b['coupon_discount']),
                'points_redeemed' => $b['points'], 'points_discount' => $r($b['points_discount']), 'points_earned' => $earned,
                'taxable' => $r($b['taxable']), 'cgst' => $r($b['cgst']), 'sgst' => $r($b['sgst']),
                'round_off' => $r($b['round_off']), 'total' => $r($total), 'paid' => $r($total - $due), 'due' => $r($due),
                'tendered' => $r($cash), 'change_given' => $r($cash - $cashKept), 'note' => $in['note'] ?? null,
            ]);

            foreach ($b['rows'] as $row) {
                $v = $row['variant'];
                SaleItem::create([
                    'sale_id' => $sale->id, 'variant_id' => $v->id, 'name' => $v->product->name, 'size' => $v->size, 'color' => $v->color,
                    'sku' => $v->sku, 'hsn' => $v->product->hsn, 'unit' => $v->product->unit, 'qty' => $row['qty'],
                    'mrp' => max($v->mrp, $row['price']), 'price' => $row['price'], 'discount' => $r($row['discount']), 'bill_share' => $r($row['share']),
                    'tax_rate' => $row['rate'], 'taxable' => $r($row['taxable']), 'tax' => $r($row['tax']), 'total' => $r($row['total']), 'cost' => $v->cost,
                ]);
            }
            foreach ($need as $id => $qty) {
                Stock::move($variants[$id], -$qty, 'sale', $sale->invoice_no, null, null, $s['allow_negative_stock']);
            }

            $ref = ['sale_id' => $sale->id, 'customer_id' => $customer?->id];
            if ($cashKept > 0) {
                Ledger::pay('sale', 'cash', $r($cashKept), $ref);
            }
            foreach ($in['payments'] ?? [] as $p) {
                if ($p['method'] === 'cash' || $p['amount'] <= 0) {
                    continue;
                }
                if ($p['method'] === 'credit_note') {
                    $p['reference'] = self::useCreditNote($p['reference'] ?? '', (float) $p['amount']);
                }
                Ledger::pay('sale', $p['method'], $p['amount'], $ref + ['reference' => $p['reference'] ?? null]);
            }

            if ($customer) {
                $customer->points = $customer->points - $b['points'] + $earned;
                $customer->save();
                Ledger::customer($customer, $r($due), 'sale', $sale->invoice_no);
            }
            $coupon?->increment('used');
            if (! empty($in['held_id'])) {
                DB::table('held_bills')->where('id', $in['held_id'])->delete();
            }

            return $sale;
        }, 3);
    }

    private static function useCreditNote(string $code, float $amount): string
    {
        $cn = CreditNote::where('code', strtoupper(trim($code)))->lockForUpdate()->first();
        if (! $cn) {
            self::fail('payments', 'This credit note number does not exist.');
        }
        if ((float) $cn->balance < $amount) {
            self::fail('payments', "Credit note {$cn->code} has only ₹".(float) $cn->balance.' left.');
        }
        $cn->update(['balance' => round($cn->balance - $amount, 2)]);

        return $cn->code;
    }

    /** What the web app and the receipt show. */
    public static function full(int $id): Sale
    {
        return Sale::with(['items', 'payments', 'customer', 'user', 'salesperson', 'returns'])->findOrFail($id);
    }
}
