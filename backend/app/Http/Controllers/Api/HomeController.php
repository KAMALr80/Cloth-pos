<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HomeController extends Controller
{
    public function __invoke(Request $r)
    {
        $senior = $r->user()->isSenior();
        $sales = fn () => DB::table('sales')->when(! $senior, fn ($q) => $q->where('user_id', $r->user()->id)); // cashiers see their own bills
        $day = fn ($from, $to) => $sales()->where('created_at', '>=', $from)->where('created_at', '<=', $to)
            ->selectRaw('count(*) as bills, coalesce(sum(total),0) as total')->first();

        $out = [
            'today' => $day(now()->startOfDay(), now()),
            'last_week' => $day(now()->subWeek()->startOfDay(), now()->subWeek()), // same weekday, up to the same time
            'pieces' => (float) DB::table('sale_items as i')->join('sales as s', 's.id', 'i.sale_id')->when(! $senior, fn ($q) => $q->where('s.user_id', $r->user()->id))
                ->where('s.created_at', '>=', now()->startOfDay())->sum('i.qty'),
            'methods' => DB::table('payments')->where('type', 'sale')->when(! $senior, fn ($q) => $q->where('user_id', $r->user()->id))
                ->where('created_at', '>=', now()->startOfDay())->groupBy('method')->get(['method', DB::raw('sum(amount) as amount')]),
            'recent' => $sales()->leftJoin('customers as c', 'c.id', 'sales.customer_id')->orderByDesc('sales.id')->limit(6)
                ->get(['sales.id', 'invoice_no', 'sales.created_at', 'total', 'sales.due', 'c.name as customer']),
            'alterations' => DB::table('alterations as a')->join('customers as c', 'c.id', 'a.customer_id')->where('status', '!=', 'delivered')
                ->where('due_on', '<=', now()->addDay()->toDateString())->orderBy('due_on')->limit(5)->get(['a.id', 'ticket_no', 'garment', 'due_on', 'status', 'c.name as customer']),
            'low' => DB::table('variants as v')->join('products as p', 'p.id', 'v.product_id')->where('v.is_active', true)->where('p.is_active', true)
                ->whereColumn('v.stock', '<=', 'v.reorder_level')->orderBy('v.stock')->limit(6)->get(['v.id', 'p.name', 'v.size', 'v.color', 'v.color_hex', 'p.weave', 'p.unit', 'v.stock']),
            'low_count' => DB::table('variants as v')->join('products as p', 'p.id', 'v.product_id')->where('v.is_active', true)->where('p.is_active', true)->whereColumn('v.stock', '<=', 'v.reorder_level')->count(),
        ];
        if ($senior) {
            $out += [
                'days' => DB::table('sales')->where('created_at', '>=', now()->subDays(13)->startOfDay())->groupBy('day')->orderBy('day')
                    ->get([DB::raw('date(created_at) as day'), DB::raw('sum(total) as total'), DB::raw('count(*) as bills')]),
                'due_total' => (float) DB::table('customers')->sum('due'),
                'due_people' => DB::table('customers')->where('due', '>', 0)->count(),
                'top' => DB::table('sale_items as i')->join('sales as s', 's.id', 'i.sale_id')->join('variants as v', 'v.id', 'i.variant_id')->join('products as p', 'p.id', 'v.product_id')
                    ->where('s.created_at', '>=', now()->subDays(7)->startOfDay())->groupBy('p.id', 'p.name', 'p.weave')->orderByDesc('total')->limit(5)
                    ->get(['p.name', 'p.weave', DB::raw('min(v.color_hex) as color_hex'), DB::raw('sum(i.qty) as qty'), DB::raw('sum(i.total) as total')]),
            ];
        }

        return response()->json($out);
    }
}
