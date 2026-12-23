<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\Shift;
use App\Services\Ledger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ShiftController extends Controller
{
    public function current(Request $r)
    {
        $s = Shift::openFor($r->user()->id);
        if (! $s) {
            return response()->json(['shift' => null]);
        }

        return response()->json(['shift' => $s, 'summary' => [
            'bills' => DB::table('sales')->where('shift_id', $s->id)->count(),
            'total' => DB::table('sales')->where('shift_id', $s->id)->sum('total'),
            'expected_cash' => $s->expectedCash(),
            'rows' => DB::table('payments')->where('shift_id', $s->id)->groupBy('type', 'method')->get(['type', 'method', DB::raw('sum(amount) as amount')]),
        ]]);
    }

    public function open(Request $r)
    {
        $in = $r->validate(['opening_cash' => 'required|numeric|min:0|max:9999999']);
        $s = DB::transaction(function () use ($r, $in) {
            DB::table('users')->where('id', $r->user()->id)->lockForUpdate()->first();

            return Shift::openFor($r->user()->id) ?? Shift::create($in + ['user_id' => $r->user()->id, 'opened_at' => now()]);
        });

        return response()->json($s->fresh());
    }

    public function close(Request $r)
    {
        $in = $r->validate(['counted_cash' => 'required|numeric|min:0', 'note' => 'nullable|string|max:200']);
        $s = Shift::openFor($r->user()->id) ?? abort(422, 'The register is not open.');
        $s->update($in + ['expected_cash' => $s->expectedCash(), 'closed_at' => now()]);
        Ledger::audit('register closed', "#{$s->id}", 'Difference ₹'.round($s->counted_cash - $s->expected_cash, 2));

        return response()->json($s);
    }

    /** Cash put in or taken out of the drawer, for example a bank deposit. */
    public function cash(Request $r)
    {
        $in = $r->validate(['type' => 'required|in:cash_in,cash_out', 'amount' => 'required|numeric|min:0.01', 'note' => 'required|string|max:200']);
        Ledger::pay($in['type'], 'cash', $in['type'] === 'cash_in' ? $in['amount'] : -$in['amount'], ['note' => $in['note']]);
        Ledger::audit(str_replace('_', ' ', $in['type']), null, "₹{$in['amount']} {$in['note']}");

        return response()->json(['ok' => true]);
    }

    public function index()
    {
        return response()->json(DB::table('shifts as s')->join('users as u', 'u.id', 's.user_id')->orderByDesc('s.id')->limit(100)
            ->get(['s.*', 'u.name as user', DB::raw('(select coalesce(sum(total),0) from sales where shift_id = s.id) as total')]));
    }

    public function expenses(Request $r)
    {
        $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date']);

        return response()->json(DB::table('expenses as e')->join('users as u', 'u.id', 'e.user_id')
            ->whereBetween('spent_on', [$r->input('from', now()->startOfMonth()->toDateString()), $r->input('to', now()->toDateString())])
            ->orderByDesc('spent_on')->orderByDesc('e.id')->get(['e.*', 'u.name as user']));
    }

    public function addExpense(Request $r)
    {
        $in = $r->validate(['category' => 'required|string|max:40', 'amount' => 'required|numeric|min:0.01', 'method' => 'required|in:cash,upi,card,bank', 'note' => 'nullable|string|max:200', 'spent_on' => 'required|date|before_or_equal:today']);
        $e = DB::transaction(function () use ($in, $r) {
            Ledger::pay('expense', $in['method'], -$in['amount'], ['note' => $in['category']]);

            return Expense::create($in + ['user_id' => $r->user()->id]);
        });

        return response()->json($e, 201);
    }
}
