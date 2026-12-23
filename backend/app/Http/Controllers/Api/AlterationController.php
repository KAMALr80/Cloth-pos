<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alteration;
use App\Services\Counter;
use App\Services\Ledger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AlterationController extends Controller
{
    public function index(Request $r)
    {
        return response()->json(Alteration::with('customer')
            ->when($r->status === 'delivered', fn ($q) => $q->where('status', 'delivered')->orderByDesc('id')->limit(100), fn ($q) => $q->where('status', '!=', 'delivered')->orderBy('due_on'))
            ->get());
    }

    public function store(Request $r)
    {
        $in = $r->validate([
            'customer_id' => 'required|exists:customers,id', 'sale_id' => 'nullable|exists:sales,id', 'garment' => 'required|string|max:120', 'work' => 'required|string|max:1000',
            'measurements' => 'nullable|array', 'tailor' => 'nullable|string|max:80', 'charge' => 'nullable|numeric|min:0', 'due_on' => 'required|date',
        ]);
        $in['charge'] ??= 0;

        return response()->json(Alteration::create($in + ['ticket_no' => Counter::doc('AL'), 'user_id' => $r->user()->id])->fresh('customer'), 201);
    }

    public function update(Request $r, int $id)
    {
        $in = $r->validate(['status' => 'sometimes|in:pending,stitching,ready,delivered', 'tailor' => 'nullable|string|max:80', 'due_on' => 'sometimes|date', 'method' => 'nullable|in:cash,upi,card']);
        $a = DB::transaction(function () use ($in, $id) {
            $a = Alteration::lockForUpdate()->findOrFail($id);
            $left = round($a->charge - $a->paid, 2);
            if (($in['status'] ?? '') === 'delivered' && $left > 0) {
                if (empty($in['method'])) {
                    throw ValidationException::withMessages(['method' => "Collect ₹$left first."]);
                }
                Ledger::pay('alteration', $in['method'], $left, ['customer_id' => $a->customer_id, 'reference' => $a->ticket_no]);
                $a->paid = $a->charge;
            }
            unset($in['method']);
            $a->fill($in)->save();

            return $a;
        });

        return response()->json($a);
    }
}
