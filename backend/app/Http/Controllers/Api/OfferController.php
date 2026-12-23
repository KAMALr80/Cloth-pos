<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Services\SaleService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OfferController extends Controller
{
    public function check(Request $r)
    {
        return response()->json(SaleService::coupon((string) $r->code ?: '-'));
    }

    public function index()
    {
        return response()->json(Coupon::orderByDesc('id')->get());
    }

    public function save(Request $r, ?int $id = null)
    {
        $r->merge(['code' => strtoupper(trim((string) $r->code))]);
        $in = $r->validate([
            'code' => ['required', 'alpha_dash', 'max:30', Rule::unique('coupons')->ignore($id)], 'type' => 'required|in:pct,amt',
            'value' => ['required', 'numeric', 'min:0.01', $r->type === 'pct' ? 'max:100' : 'max:100000'], 'min_bill' => 'nullable|numeric|min:0', 'max_discount' => 'nullable|numeric|min:0',
            'starts_on' => 'nullable|date', 'ends_on' => 'nullable|date', 'usage_limit' => 'nullable|integer|min:1', 'is_active' => 'boolean',
        ]);
        $in['min_bill'] ??= 0;
        $c = $id ? Coupon::findOrFail($id) : new Coupon;
        $c->fill($in)->save();

        return response()->json($c);
    }
}
