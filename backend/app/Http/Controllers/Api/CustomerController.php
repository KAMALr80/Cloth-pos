<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Sale;
use App\Services\Ledger;
use App\Services\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CustomerController extends Controller
{
    public function index(Request $r)
    {
        $q = Customer::query()->select('customers.*')
            ->selectSub(DB::table('sales')->selectRaw('coalesce(sum(total - refunded), 0)')->whereColumn('customer_id', 'customers.id'), 'spent')
            ->selectSub(DB::table('sales')->selectRaw('max(created_at)')->whereColumn('customer_id', 'customers.id'), 'last_visit');
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('name', 'like', "%$t%")->orWhere('phone', 'like', "%$t%"));
        }
        if ($r->filter === 'due') {
            $q->where('due', '>', 0)->orderByDesc('due');
        }

        return response()->json($q->orderBy('name')->paginate(min(50, (int) $r->input('per_page', 40))));
    }

    private function rules(?int $id = null): array
    {
        return [
            'name' => 'required|string|max:120', 'phone' => ['required', 'regex:/^\d{10}$/', Rule::unique('customers')->ignore($id)], 'email' => 'nullable|email|max:120',
            'address' => 'nullable|string|max:250', 'gstin' => 'nullable|string|max:15', 'birthday' => 'nullable|date', 'notes' => 'nullable|string|max:250',
            'measurements' => 'nullable|array', 'measurements.*' => 'nullable|string|max:20', 'credit_limit' => 'nullable|numeric|min:0',
        ];
    }

    private const MESSAGES = ['phone.regex' => 'Enter a 10-digit mobile number.', 'phone.unique' => 'This mobile number is already saved.'];

    public function store(Request $r)
    {
        $in = $r->validate($this->rules(), self::MESSAGES);
        if (! $r->user()->isSenior() || ! isset($in['credit_limit'])) {
            $in['credit_limit'] = Settings::get('default_credit_limit');
        }

        return response()->json(Customer::create($in)->fresh(), 201);
    }

    public function update(Request $r, int $id)
    {
        $in = $r->validate($this->rules($id), self::MESSAGES);
        if (! $r->user()->isSenior() || ! isset($in['credit_limit'])) {
            unset($in['credit_limit']);
        }
        $c = Customer::findOrFail($id);
        $c->update($in);

        return response()->json($c);
    }

    public function show(int $id)
    {
        $c = Customer::findOrFail($id);

        return response()->json($c->toArray() + [
            'ledger' => DB::table('customer_ledger')->where('customer_id', $id)->orderByDesc('id')->limit(100)->get(),
            'sales' => DB::table('sales')->where('customer_id', $id)->orderByDesc('id')->limit(50)->get(['id', 'invoice_no', 'created_at', 'total', 'due', 'refunded']),
            'credit_notes' => DB::table('credit_notes')->where('customer_id', $id)->where('balance', '>', 0)->get(['code', 'amount', 'balance']),
            'spent' => DB::table('sales')->where('customer_id', $id)->sum(DB::raw('total - refunded')),
        ]);
    }

    /** Money received against udhaar. It clears the oldest bills first. */
    public function receive(Request $r, int $id)
    {
        $in = $r->validate(['amount' => 'required|numeric|min:0.01', 'method' => 'required|in:cash,upi,card', 'reference' => 'nullable|string|max:80']);
        $c = DB::transaction(function () use ($in, $id) {
            // Bills before customer: the same order as a return, so the two can never block each other.
            $sales = Sale::where('customer_id', $id)->where('due', '>', 0)->orderBy('id')->lockForUpdate()->get();
            $c = Customer::lockForUpdate()->findOrFail($id);
            $amount = round((float) $in['amount'], 2);
            if ($amount > (float) $c->due) {
                throw ValidationException::withMessages(['amount' => 'Only ₹'.(float) $c->due.' is due.']);
            }
            Ledger::customer($c, -$amount, 'receipt', null, strtoupper($in['method']).' '.($in['reference'] ?? ''));
            Ledger::pay('due_receipt', $in['method'], $amount, ['customer_id' => $id, 'reference' => $in['reference'] ?? null]);
            $left = $amount;
            foreach ($sales as $s) {
                $take = min($left, (float) $s->due);
                if ($take <= 0) {
                    break;
                }
                $s->update(['due' => round($s->due - $take, 2), 'paid' => round($s->paid + $take, 2)]);
                $left = round($left - $take, 2);
            }

            return $c;
        });

        return response()->json($c);
    }
}
