<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Supplier;
use App\Services\Counter;
use App\Services\Ledger;
use App\Services\Stock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseController extends Controller
{
    public function index()
    {
        return response()->json(Purchase::with('supplier:id,name')->withSum('items as pieces', 'qty')->orderByDesc('id')->paginate(40));
    }

    public function show(int $id)
    {
        return response()->json(Purchase::with(['supplier', 'items.variant.product:id,name'])->findOrFail($id));
    }

    public function store(Request $r)
    {
        $in = $r->validate([
            'supplier_id' => 'required|exists:suppliers,id', 'bill_no' => 'nullable|string|max:40', 'bill_date' => 'required|date', 'note' => 'nullable|string|max:200',
            'paid' => 'numeric|min:0', 'method' => 'nullable|in:cash,upi,card,bank', 'items' => 'required|array|min:1|max:500',
            'items.*.variant_id' => 'required|integer', 'items.*.qty' => 'required|numeric|min:0.01', 'items.*.cost' => 'required|numeric|min:0',
            'items.*.tax_rate' => 'numeric|min:0|max:50', 'items.*.price' => 'nullable|numeric|min:0.01',
        ]);
        $purchase = DB::transaction(function () use ($in) {
            $sub = $tax = 0;
            foreach ($in['items'] as $i) {
                $line = round($i['qty'] * $i['cost'], 2);
                $sub += $line;
                $tax += round($line * ($i['tax_rate'] ?? 5) / 100, 2);
            }
            $total = round($sub + $tax, 2);
            $paid = (float) ($in['paid'] ?? 0);
            if ($paid > $total) {
                throw ValidationException::withMessages(['paid' => 'The amount paid is more than the bill.']);
            }
            $p = Purchase::create([
                'purchase_no' => Counter::doc('PO'), 'supplier_id' => $in['supplier_id'], 'bill_no' => $in['bill_no'] ?? null, 'bill_date' => $in['bill_date'],
                'subtotal' => $sub, 'tax' => $tax, 'total' => $total, 'paid' => $paid, 'user_id' => auth()->id(), 'note' => $in['note'] ?? null,
            ]);
            $vs = Stock::lock(array_column($in['items'], 'variant_id'));
            foreach ($in['items'] as $i) {
                $v = $vs[$i['variant_id']] ?? throw ValidationException::withMessages(['items' => 'An item no longer exists.']);
                PurchaseItem::create(['purchase_id' => $p->id, 'variant_id' => $v->id, 'qty' => $i['qty'], 'cost' => $i['cost'], 'tax_rate' => $i['tax_rate'] ?? 5, 'total' => round($i['qty'] * $i['cost'] * (1 + ($i['tax_rate'] ?? 5) / 100), 2)]);
                $old = max(0, (float) $v->stock); // moving average cost
                $v->cost = round(($old * $v->cost + $i['qty'] * $i['cost']) / ($old + $i['qty']), 2);
                if (! empty($i['price'])) {
                    $v->price = $i['price'];
                    $v->mrp = max($v->mrp, $i['price']);
                }
                Stock::move($v, (float) $i['qty'], 'purchase', $p->purchase_no);
            }
            Supplier::where('id', $in['supplier_id'])->increment('balance', round($total - $paid, 2));
            if ($paid > 0) {
                Ledger::pay('supplier', $in['method'] ?? 'cash', -$paid, ['supplier_id' => $in['supplier_id'], 'reference' => $p->purchase_no]);
            }

            return $p;
        }, 3);

        return response()->json($purchase, 201);
    }

    public function suppliers()
    {
        return response()->json(Supplier::orderBy('name')->get());
    }

    public function saveSupplier(Request $r, ?int $id = null)
    {
        $in = $r->validate(['name' => 'required|string|max:120', 'phone' => 'nullable|string|max:20', 'gstin' => 'nullable|string|max:15', 'address' => 'nullable|string|max:250']);

        return response()->json(Supplier::updateOrCreate(['id' => $id], $in));
    }

    public function paySupplier(Request $r, int $id)
    {
        $in = $r->validate(['amount' => 'required|numeric|min:0.01', 'method' => 'required|in:cash,upi,card,bank', 'reference' => 'nullable|string|max:80']);
        DB::transaction(function () use ($in, $id) {
            $s = Supplier::lockForUpdate()->findOrFail($id);
            if ($in['amount'] > $s->balance) {
                throw ValidationException::withMessages(['amount' => 'Only ₹'.(float) $s->balance.' is owed.']);
            }
            $s->update(['balance' => round($s->balance - $in['amount'], 2)]);
            Ledger::pay('supplier', $in['method'], -$in['amount'], ['supplier_id' => $id, 'reference' => $in['reference'] ?? null]);
        });

        return response()->json(['ok' => true]);
    }
}
