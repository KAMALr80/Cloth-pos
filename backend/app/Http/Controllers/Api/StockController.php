<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Ledger;
use App\Services\Stock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockController extends Controller
{
    /** One row per size and colour. */
    public function index(Request $r)
    {
        $q = DB::table('variants as v')->join('products as p', 'p.id', 'v.product_id')->where('v.is_active', true)->where('p.is_active', true);
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('p.name', 'like', "%$t%")->orWhere('v.sku', 'like', "$t%")->orWhere('v.barcode', $t)->orWhere('v.color', 'like', "$t%"));
        }
        match ($r->filter) {
            'low' => $q->whereColumn('v.stock', '<=', 'v.reorder_level')->where('v.stock', '>', 0),
            'out' => $q->where('v.stock', '<=', 0),
            default => null,
        };
        if ($r->ids) {
            $q->whereIn('v.id', explode(',', $r->ids));
        }
        if ($r->product_id) {
            $q->where('p.id', $r->product_id);
        }

        return response()->json($q->orderBy('p.name')->orderBy('v.id')->paginate(60, ['v.*', 'p.name', 'p.style_code', 'p.unit', 'p.weave']));
    }

    public function moves(int $id)
    {
        return response()->json(DB::table('stock_moves as m')->leftJoin('users as u', 'u.id', 'm.user_id')->where('variant_id', $id)
            ->orderByDesc('m.id')->limit(100)->get(['m.*', 'u.name as user']));
    }

    public function adjust(Request $r, int $id)
    {
        $in = $r->validate(['qty' => 'required|numeric|not_in:0|min:-99999|max:99999', 'type' => 'required|in:adjust,damage,supplier_return', 'note' => 'nullable|string|max:200']);
        DB::transaction(function () use ($in, $id) {
            $v = Stock::lock([$id])[$id] ?? abort(404);
            $qty = $in['type'] === 'adjust' ? $in['qty'] : -abs($in['qty']);
            Stock::move($v, (float) $qty, $in['type'], null, $in['note'] ?? null, null, false);
            Ledger::audit('stock '.$in['type'], $v->sku, "$qty ".($in['note'] ?? ''));
        });

        return response()->json(['ok' => true]);
    }

    /** A physical count: stock becomes what was counted. */
    public function count(Request $r)
    {
        $in = $r->validate(['items' => 'required|array|min:1|max:1000', 'items.*.variant_id' => 'required|integer', 'items.*.qty' => 'required|numeric|min:0']);
        $changed = DB::transaction(function () use ($in) {
            $vs = Stock::lock(array_column($in['items'], 'variant_id'));
            $n = 0;
            foreach ($in['items'] as $i) {
                $diff = round($i['qty'] - (float) $vs[$i['variant_id']]->stock, 2);
                if ($diff != 0) {
                    Stock::move($vs[$i['variant_id']], $diff, 'count', null, 'Stock count', null, true);
                    $n++;
                }
            }
            Ledger::audit('stock count', null, count($in['items'])." counted, $n changed");

            return $n;
        });

        return response()->json(['changed' => $changed]);
    }
}
