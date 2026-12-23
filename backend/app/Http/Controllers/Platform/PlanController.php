<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Platform\Plan;
use App\Models\Platform\Shop;
use App\Services\Subscriptions;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PlanController extends Controller
{
    public function index()
    {
        return response()->json(Plan::orderByDesc('is_active')->orderBy('sort')->orderBy('price')->get()
            ->map(fn ($p) => $p->toArray() + ['shops' => Shop::where('plan_id', $p->id)->count()]));
    }

    /** Shops that already bought a plan keep what they bought; a change is for the next payment. */
    public function save(Request $r, ?int $id = null)
    {
        $in = $r->validate([
            'name' => 'required|string|max:60', 'tagline' => 'nullable|string|max:120', 'price' => 'required|numeric|min:0|max:9999999', 'days' => 'required|integer|min:1|max:3660',
            'features' => 'present|array', 'features.*' => Rule::in(Shop::FEATURES), 'max_staff' => 'nullable|integer|min:1', 'max_products' => 'nullable|integer|min:1',
            'sort' => 'integer|min:0', 'is_popular' => 'boolean', 'is_active' => 'boolean',
        ]);
        $plan = $id ? Plan::findOrFail($id) : new Plan;
        $plan->fill($in)->save();
        Subscriptions::log($r->attributes->get('admin')->id, null, $id ? 'plan changed' : 'plan added', "{$plan->name}, ₹".(float) $plan->price);

        return response()->json($plan);
    }
}
