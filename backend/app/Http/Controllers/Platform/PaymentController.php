<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Platform\Shop;
use App\Models\Platform\SubscriptionPayment;
use App\Services\Subscriptions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PaymentController extends Controller
{
    public static function rows()
    {
        return DB::table('subscription_payments as p')->join('shops as s', 's.id', 'p.shop_id')->leftJoin('plans as pl', 'pl.id', 'p.plan_id')
            ->select('p.*', 's.name as shop', 's.owner_name', 's.phone', 's.code', 's.expires_on', 'pl.days as plan_days', 'pl.features as plan_features', 'pl.max_staff as plan_staff', 'pl.max_products as plan_products');
    }

    public function index(Request $r)
    {
        $q = self::rows();
        if (in_array($r->status, ['pending', 'approved', 'rejected'], true)) {
            $q->where('p.status', $r->status);
        }
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('p.utr', 'like', "%$t%")->orWhere('p.ref', 'like', "%$t%")->orWhere('s.name', 'like', "%$t%")->orWhere('s.phone', 'like', "%$t%"));
        }

        return response()->json($q->orderBy('p.id', $r->status === 'pending' ? 'asc' : 'desc')->paginate(40));
    }

    /** The admin's decision: how long, which parts, how many logins and products. */
    public static function terms(Request $r): array
    {
        $in = $r->validate([
            'days' => 'required|integer|min:1|max:3660', 'features' => 'present|array', 'features.*' => 'string|max:40',
            'max_staff' => 'nullable|integer|min:1|max:10000', 'max_products' => 'nullable|integer|min:1|max:1000000', 'amount' => 'nullable|numeric|min:0|max:9999999',
        ]);
        // An old plan may still name a part that no longer exists; it is left out, not refused.
        $in['features'] = array_values(array_intersect(Shop::FEATURES, $in['features']));

        return $in;
    }

    public function approve(Request $r, int $id)
    {
        return response()->json(Subscriptions::approve($id, self::terms($r), $r->attributes->get('admin')->id));
    }

    public function reject(Request $r, int $id)
    {
        $in = $r->validate(['reason' => 'required|string|max:200']);
        $admin = $r->attributes->get('admin')->id;
        $done = SubscriptionPayment::where('id', $id)->where('status', 'pending')->update(['status' => 'rejected', 'reason' => $in['reason'], 'admin_id' => $admin, 'decided_at' => now()]);
        abort_unless((bool) $done, 422, 'This payment has already been answered.');
        $p = SubscriptionPayment::find($id);
        Subscriptions::log($admin, $p->shop_id, 'payment rejected', "{$p->ref}, {$in['reason']}");

        return response()->json($p);
    }

    public function screenshot(int $id)
    {
        $file = SubscriptionPayment::findOrFail($id)->screenshot;
        abort_unless($file && Storage::disk('local')->exists("payments/$file"), 404);

        return Storage::disk('local')->response("payments/$file", null, ['Cache-Control' => 'private, max-age=600']);
    }
}
