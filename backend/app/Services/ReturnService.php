<?php

namespace App\Services;

use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\ReturnItem;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ReturnService
{
    private static function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }

    /** @param array $in items[{sale_item_id, qty, restock}], method, reason */
    public static function create(int $saleId, array $in): SaleReturn
    {
        return DB::transaction(function () use ($saleId, $in) {
            $sale = Sale::lockForUpdate()->findOrFail($saleId);
            $user = auth()->user();
            $s = Settings::all();
            if (! $user->isSenior()) {
                if ($sale->created_at->copy()->addDays($s['return_days'])->endOfDay()->isPast()) {
                    self::fail('sale', "The {$s['return_days']}-day return period is over. Ask a manager.");
                }
                if ($in['method'] !== 'credit_note') {
                    self::fail('method', 'You can give a credit note. Ask a manager to pay money back.');
                }
            }

            $items = SaleItem::where('sale_id', $sale->id)->lockForUpdate()->get()->keyBy('id');
            $rows = [];
            $sum = 0;
            foreach ($in['items'] as $i) {
                $item = $items[$i['sale_item_id']] ?? self::fail('items', 'This item is not on the bill.');
                $qty = round((float) $i['qty'], 2);
                if ($qty <= 0) {
                    continue;
                }
                $already = (float) $item->returned_qty;
                if ($already + $qty > (float) $item->qty + 0.001) {
                    self::fail('items', 'Only '.((float) $item->qty - $already)." of {$item->name} can still be returned.");
                }
                if ($item->unit === 'pcs' && floor($qty) != $qty) {
                    self::fail('items', "{$item->name} is returned by the piece.");
                }
                // Worked out from the running total, so part returns always add up to what was paid.
                $upto = Bill::round(Bill::paise($item->total) * ($already + $qty) / (float) $item->qty);
                $amount = $upto - Bill::paise($item->returned_amount);
                $taxable = Bill::round($amount * 100 / (100 + (float) $item->tax_rate));
                $item->update(['returned_qty' => $already + $qty, 'returned_amount' => $upto / 100]);
                $rows[] = [$item, $qty, $amount, $taxable, $i['restock'] ?? true];
                $sum += $amount;
            }
            if (! $rows) {
                self::fail('items', 'Choose at least one item to return.');
            }

            $left = Bill::paise($sale->total) - Bill::paise($sale->refunded);
            $allBack = $items->every(fn ($x) => abs($x->qty - $x->returned_qty) < 0.001);
            $total = $allBack ? $left : min($left, $s['round_off'] ? Bill::round($sum / 100) * 100 : $sum);

            $customer = $sale->customer_id ? Customer::lockForUpdate()->find($sale->customer_id) : null;
            $adjust = min(Bill::paise($sale->due), $total); // first clear what is unpaid on this bill
            $refund = $total - $adjust;

            $ret = SaleReturn::create([
                'return_no' => Counter::doc('RT'), 'sale_id' => $sale->id, 'customer_id' => $sale->customer_id, 'user_id' => $user->id,
                'total' => $total / 100, 'due_adjusted' => $adjust / 100, 'refund' => $refund / 100,
                'method' => $refund ? $in['method'] : null, 'reason' => $in['reason'] ?? null, 'created_at' => now(),
            ]);

            $variants = Stock::lock(array_filter(array_map(fn ($r) => $r[0]->variant_id, $rows)));
            foreach ($rows as [$item, $qty, $amount, $taxable, $restock]) {
                ReturnItem::create([
                    'return_id' => $ret->id, 'sale_item_id' => $item->id, 'qty' => $qty,
                    'taxable' => $taxable / 100, 'tax' => ($amount - $taxable) / 100, 'amount' => $amount / 100, 'restocked' => $restock,
                ]);
                if ($restock && isset($variants[$item->variant_id])) {
                    Stock::move($variants[$item->variant_id], $qty, 'return', $ret->return_no);
                }
            }

            if ($refund > 0) {
                if ($in['method'] === 'credit_note') {
                    $code = 'CN'.Counter::next('cn').strtoupper(Str::random(4));
                    CreditNote::create(['code' => $code, 'return_id' => $ret->id, 'customer_id' => $sale->customer_id, 'amount' => $refund / 100, 'balance' => $refund / 100]);
                    $ret->update(['credit_note_code' => $code]);
                } else {
                    Ledger::pay('refund', $in['method'], -$refund / 100, ['sale_id' => $sale->id, 'customer_id' => $sale->customer_id, 'reference' => $ret->return_no]);
                }
            }

            if ($customer) {
                // Points earned on returned goods go back to the shop, points spent on them go back to the customer.
                $share = $sale->total > 0 ? $total / Bill::paise($sale->total) : 1;
                $customer->points = max(0, $customer->points - (int) round($sale->points_earned * $share) + (int) round($sale->points_redeemed * $share));
                $customer->save();
                Ledger::customer($customer, -$adjust / 100, 'return', $ret->return_no);
            }
            $sale->update(['refunded' => ($total + Bill::paise($sale->refunded)) / 100, 'due' => (Bill::paise($sale->due) - $adjust) / 100]);
            Ledger::audit('return', $ret->return_no, "{$sale->invoice_no}, ₹".($total / 100));

            return $ret->fresh();
        }, 3);
    }
}
