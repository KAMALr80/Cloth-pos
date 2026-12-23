<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    private $from;

    private $to;

    public function show(Request $r, string $name)
    {
        $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date|after_or_equal:from']);
        $this->from = ($r->date('from') ?? now()->subDays(29))->startOfDay();
        $this->to = ($r->date('to') ?? now())->endOfDay();
        abort_unless(in_array($name, ['sales', 'items', 'gst', 'staff', 'stock'], true), 404);

        return response()->json($this->$name());
    }

    private function span(string $table, string $as)
    {
        return DB::table("$table as $as")->whereBetween("$as.created_at", [$this->from, $this->to]);
    }

    private function sales(): array
    {
        $days = $this->span('sales', 's')->groupBy('day')->orderBy('day')->get([DB::raw('date(s.created_at) as day'), DB::raw('count(*) as bills'), DB::raw('sum(s.total) as total')]);
        // Profit is without GST: value of goods sold less their cost, returns taken off.
        $sold = $this->span('sales', 's')->join('sale_items as i', 'i.sale_id', 's.id')->selectRaw('coalesce(sum(i.taxable),0) as taxable, coalesce(sum(i.cost*i.qty),0) as cost, coalesce(sum(i.qty),0) as qty')->first();
        $back = $this->span('returns', 'r')->join('return_items as ri', 'ri.return_id', 'r.id')->join('sale_items as i', 'i.id', 'ri.sale_item_id')
            ->selectRaw('coalesce(sum(ri.taxable),0) as taxable, coalesce(sum(if(ri.restocked, i.cost*ri.qty, 0)),0) as cost, coalesce(sum(ri.qty),0) as qty')->first();
        $t = $this->span('sales', 's')->selectRaw('count(*) as bills, coalesce(sum(total),0) as total, coalesce(sum(line_discount+bill_discount+coupon_discount+points_discount),0) as discount, coalesce(sum(cgst+sgst),0) as tax')->first();
        $returns = (float) $this->span('returns', 'r')->sum('total');
        $expenses = (float) DB::table('expenses')->whereBetween('spent_on', [$this->from->toDateString(), $this->to->toDateString()])->sum('amount');
        $profit = round($sold->taxable - $back->taxable - $sold->cost + $back->cost, 2);

        return [
            'days' => $days,
            'totals' => ['bills' => $t->bills, 'total' => $t->total, 'discount' => $t->discount, 'tax' => $t->tax, 'returned' => $returns, 'qty' => $sold->qty - $back->qty,
                'gross_profit' => $profit, 'expenses' => $expenses, 'net_profit' => round($profit - $expenses, 2)],
            'methods' => $this->span('payments', 'p')->whereIn('type', ['sale', 'refund', 'due_receipt', 'alteration'])->groupBy('method')->get(['method', DB::raw('sum(amount) as amount')]),
            'hours' => $this->span('sales', 's')->groupBy('hour')->orderBy('hour')->get([DB::raw('hour(s.created_at) as hour'), DB::raw('count(*) as bills'), DB::raw('sum(total) as total')]),
        ];
    }

    private function items(): array
    {
        $base = fn () => $this->span('sales', 's')->join('sale_items as i', 'i.sale_id', 's.id')->leftJoin('variants as v', 'v.id', 'i.variant_id')->leftJoin('products as p', 'p.id', 'v.product_id');
        $sum = [DB::raw('sum(i.qty - i.returned_qty) as qty'), DB::raw('sum(i.total - i.returned_amount) as total'),
            DB::raw('sum((i.taxable/i.qty - i.cost) * (i.qty - i.returned_qty)) as profit')];

        return [
            'products' => $base()->groupBy('i.name')->orderByDesc('total')->limit(100)->get(['i.name as label', ...$sum]),
            'categories' => $base()->leftJoin('categories as c', 'c.id', 'p.category_id')->groupBy('label')->orderByDesc('total')->get([DB::raw("coalesce(c.name, 'Other') as label"), ...$sum]),
            'brands' => $base()->leftJoin('brands as b', 'b.id', 'p.brand_id')->groupBy('label')->orderByDesc('total')->get([DB::raw("coalesce(b.name, 'No brand') as label"), ...$sum]),
            'sizes' => $base()->groupBy('i.size')->orderByDesc('qty')->limit(20)->get(['i.size as label', ...$sum]),
            'colors' => $base()->where('i.color', '!=', '')->groupBy('i.color')->orderByDesc('qty')->limit(20)->get(['i.color as label', DB::raw('min(v.color_hex) as color_hex'), ...$sum]),
        ];
    }

    private function gst(): array
    {
        $rows = function (string $by) {
            $sold = $this->span('sales', 's')->join('sale_items as i', 'i.sale_id', 's.id')->selectRaw("$by, i.qty as qty, i.taxable as taxable, i.tax as tax");
            $back = $this->span('returns', 'r')->join('return_items as x', 'x.return_id', 'r.id')->join('sale_items as i', 'i.id', 'x.sale_item_id')->selectRaw("$by, -x.qty, -x.taxable, -x.tax");
            $cols = str_replace('i.', '', $by);

            return DB::query()->fromSub($sold->unionAll($back), 't')->groupByRaw($cols)->orderByRaw($cols)
                ->selectRaw("$cols, sum(qty) as qty, sum(taxable) as taxable, sum(tax)/2 as cgst, sum(tax)/2 as sgst, sum(taxable+tax) as total")->get();
        };
        $in = DB::table('purchases')->whereBetween('bill_date', [$this->from->toDateString(), $this->to->toDateString()])->selectRaw('coalesce(sum(subtotal),0) as taxable, coalesce(sum(tax),0) as tax')->first();

        return ['rates' => $rows('i.tax_rate'), 'hsn' => $rows('i.hsn, i.unit, i.tax_rate'), 'input' => $in];
    }

    private function staff(): array
    {
        return ['staff' => $this->span('sales', 's')->join('users as u', DB::raw('coalesce(s.salesperson_id, s.user_id)'), 'u.id')->groupBy('u.id', 'u.name', 'u.commission_pct')->orderByDesc('total')
            ->get(['u.name as label', 'u.commission_pct', DB::raw('count(*) as bills'), DB::raw('sum(s.total - s.refunded) as total'), DB::raw('round(sum(s.taxable * if(s.total > 0, (s.total - s.refunded) / s.total, 1)) * u.commission_pct / 100, 2) as commission')])];
    }

    private function stock(): array
    {
        $live = fn () => DB::table('variants as v')->join('products as p', 'p.id', 'v.product_id')->where('v.is_active', true)->where('p.is_active', true)->where('v.stock', '>', 0);

        return [
            'totals' => $live()->selectRaw('coalesce(sum(v.stock),0) as qty, coalesce(sum(v.stock*v.cost),0) as stock_value, coalesce(sum(v.stock*v.price),0) as retail_value')->first(),
            'categories' => $live()->leftJoin('categories as c', 'c.id', 'p.category_id')->groupBy('label')->orderByDesc('stock_value')
                ->get([DB::raw("coalesce(c.name, 'Other') as label"), DB::raw('sum(v.stock) as qty'), DB::raw('sum(v.stock*v.cost) as stock_value'), DB::raw('sum(v.stock*v.price) as retail_value')]),
            // On the shelf, not one sold in 45 days
            'slow' => $live()->where('v.created_at', '<', now()->subDays(45))
                ->whereNotExists(fn ($q) => $q->from('stock_moves as m')->whereColumn('m.variant_id', 'v.id')->where('m.type', 'sale')->where('m.created_at', '>=', now()->subDays(45)))
                ->orderByDesc('stock_value')->limit(100)->get(['p.name as label', 'v.size', 'v.color', 'v.sku', 'v.stock as qty', DB::raw('v.stock*v.cost as stock_value')]),
        ];
    }
}
