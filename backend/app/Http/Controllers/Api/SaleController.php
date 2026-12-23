<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CreditNote;
use App\Models\HeldBill;
use App\Models\Sale;
use App\Services\ReturnService;
use App\Services\SaleService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SaleController extends Controller
{
    public function index(Request $r)
    {
        $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date']);
        $q = DB::table('sales as s')->leftJoin('customers as c', 'c.id', 's.customer_id')->join('users as u', 'u.id', 's.user_id');
        if ($r->from) {
            $q->where('s.created_at', '>=', $r->date('from')->startOfDay());
        }
        if ($r->to) {
            $q->where('s.created_at', '<=', $r->date('to')->endOfDay());
        }
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('s.invoice_no', 'like', "%$t%")->orWhere('c.name', 'like', "%$t%")->orWhere('c.phone', 'like', "$t%"));
        }
        if ($r->due) {
            $q->where('s.due', '>', 0);
        }

        return response()->json($q->orderByDesc('s.id')->paginate(40, [
            's.id', 's.invoice_no', 's.created_at', 's.total', 's.due', 's.refunded', 'c.name as customer', 'c.phone', 'u.name as user',
            DB::raw('(select sum(qty) from sale_items where sale_id = s.id) as pieces'),
            DB::raw("(select group_concat(distinct method) from payments where sale_id = s.id and type = 'sale') as methods"),
        ]));
    }

    public function show(int $id)
    {
        return response()->json(SaleService::full($id));
    }

    public function store(Request $r)
    {
        $in = $r->validate([
            'client_uuid' => 'required|uuid', 'expected_total' => 'required|numeric|min:0',
            'items' => 'required|array|min:1|max:200', 'items.*.variant_id' => 'required|integer', 'items.*.qty' => 'required|numeric|min:0.01|max:9999',
            'items.*.price' => 'nullable|numeric|min:0', 'items.*.disc_type' => 'nullable|in:pct,amt', 'items.*.disc_value' => 'nullable|numeric|min:0',
            'customer_id' => 'nullable|exists:customers,id', 'salesperson_id' => 'nullable|exists:users,id',
            'disc_type' => 'nullable|in:pct,amt', 'disc_value' => 'nullable|numeric|min:0', 'coupon' => 'nullable|string|max:30',
            'points' => 'nullable|integer|min:0', 'payments' => 'array|max:6', 'payments.*.method' => 'required|in:cash,upi,card,credit_note',
            'payments.*.amount' => 'required|numeric|min:0', 'payments.*.reference' => 'nullable|string|max:80',
            'note' => 'nullable|string|max:200', 'held_id' => 'nullable|integer',
        ]);

        try {
            $id = SaleService::create($in)->id;
        } catch (UniqueConstraintViolationException) {
            // The same bill arrived twice at the same moment: give back the one that was saved.
            $id = Sale::where('client_uuid', $in['client_uuid'])->firstOrFail()->id;
        }

        return response()->json(SaleService::full($id), 201);
    }

    public function return(Request $r, int $id)
    {
        $in = $r->validate([
            'items' => 'required|array|min:1', 'items.*.sale_item_id' => 'required|integer', 'items.*.qty' => 'required|numeric|min:0',
            'items.*.restock' => 'boolean', 'method' => 'required|in:cash,upi,card,credit_note', 'reason' => 'nullable|string|max:60',
        ]);

        return response()->json(ReturnService::create($id, $in), 201);
    }

    public function creditNote(string $code)
    {
        $cn = CreditNote::where('code', strtoupper($code))->first();
        abort_unless((bool) $cn, 404, 'This credit note number does not exist.');

        return response()->json($cn);
    }

    public function held()
    {
        return response()->json(DB::table('held_bills as h')->join('users as u', 'u.id', 'h.user_id')->orderByDesc('h.id')
            ->get(['h.id', 'h.label', 'h.payload', 'h.total', 'h.created_at', 'u.name as user'])
            ->map(function ($h) {
                $h->payload = json_decode($h->payload, true);

                return $h;
            }));
    }

    public function hold(Request $r)
    {
        $in = $r->validate(['label' => 'required|string|max:80', 'payload' => 'required|array', 'total' => 'numeric']);

        return response()->json(HeldBill::create($in + ['user_id' => $r->user()->id]), 201);
    }

    public function unhold(int $id)
    {
        HeldBill::where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }
}
