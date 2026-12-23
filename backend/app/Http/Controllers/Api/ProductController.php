<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\Variant;
use App\Services\Counter;
use App\Services\Ledger;
use App\Services\Stock;
use App\Services\Tenancy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    /** Everything the billing screen sells, in one go, so search and scanning are instant. Cost is left out for cashiers. */
    public function catalog(Request $r)
    {
        $variants = Variant::where('is_active', true)->orderBy('id')
            ->get(array_merge(['id', 'product_id', 'size', 'color', 'color_hex', 'sku', 'barcode', 'mrp', 'price', 'stock'], $r->user()->isSenior() ? ['cost'] : []))
            ->groupBy('product_id');
        $products = Product::with('brand:id,name')->where('is_active', true)->orderBy('name')
            ->get(['id', 'name', 'style_code', 'category_id', 'brand_id', 'gender', 'fabric', 'weave', 'unit', 'hsn', 'tax_mode', 'tax_rate', 'image'])
            ->map(fn ($p) => $p->toArray() + ['variants' => $variants[$p->id] ?? []])
            ->filter(fn ($p) => count($p['variants']))->values();

        return response()->json($products);
    }

    public function lookups()
    {
        return response()->json([
            'categories' => Category::orderBy('sort')->orderBy('name')->get(['id', 'name']),
            'brands' => Brand::orderBy('name')->get(['id', 'name']),
            'staff' => DB::table('users')->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function index(Request $r)
    {
        $q = Product::with(['category:id,name', 'brand:id,name', 'variants' => fn ($v) => $v->where('is_active', true)
            ->select(array_merge(['id', 'product_id', 'size', 'color', 'color_hex', 'mrp', 'price', 'stock', 'reorder_level'], $r->user()->isSenior() ? ['cost'] : []))]);
        if ($t = trim((string) $r->q)) {
            $q->where(fn ($w) => $w->where('name', 'like', "%$t%")->orWhere('style_code', 'like', "%$t%")
                ->orWhereHas('variants', fn ($v) => $v->where('barcode', $t)->orWhere('sku', 'like', "$t%")));
        }
        if ($r->category_id) {
            $q->where('category_id', $r->category_id);
        }
        if ($r->filter === 'low') {
            $q->whereHas('variants', fn ($v) => $v->where('is_active', true)->whereColumn('stock', '<=', 'reorder_level'));
        }
        $q->where('is_active', $r->filter !== 'inactive');

        return response()->json($q->orderByDesc('id')->paginate(40));
    }

    public function show(Request $r, int $id)
    {
        $p = Product::with(['category', 'brand', 'variants' => fn ($v) => $v->where('is_active', true)->orderBy('id')])->findOrFail($id);
        if (! $r->user()->isSenior()) {
            $p->variants->makeHidden('cost');
        }

        return response()->json($p);
    }

    public function save(Request $r, ?int $id = null)
    {
        $in = $r->validate([
            'name' => 'required|string|max:160', 'style_code' => 'nullable|string|max:40', 'category' => 'nullable|string|max:80', 'brand' => 'nullable|string|max:80',
            'gender' => 'required|in:men,women,boys,girls,unisex', 'fabric' => 'nullable|string|max:60', 'fit' => 'nullable|string|max:40',
            'season' => 'nullable|string|max:40', 'weave' => 'required|in:plain,twill,check,stripe,print,zari', 'unit' => 'required|in:pcs,mtr',
            'hsn' => 'nullable|digits_between:4,8', 'tax_mode' => 'required|in:apparel,fixed', 'tax_rate' => 'numeric|min:0|max:50',
            'description' => 'nullable|string|max:2000', 'is_active' => 'boolean',
            'variants' => 'required|array|min:1|max:300', 'variants.*.id' => 'nullable|integer', 'variants.*.size' => 'required|string|max:20',
            'variants.*.color' => 'nullable|string|max:40', 'variants.*.color_hex' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'variants.*.barcode' => 'nullable|string|max:40', 'variants.*.mrp' => 'required|numeric|min:0.01|max:9999999', 'variants.*.price' => 'required|numeric|min:0.01|max:9999999',
            'variants.*.cost' => 'nullable|numeric|min:0', 'variants.*.stock' => 'nullable|numeric|min:0', 'variants.*.reorder_level' => 'nullable|numeric|min:0',
        ]);

        return response()->json(DB::transaction(fn () => $this->store($in, $id)), $id ? 200 : 201);
    }

    private function store(array $in, ?int $id): Product
    {
        $code = strtoupper(trim($in['style_code'] ?? '')) ?: ($id ? Product::findOrFail($id)->style_code : Counter::doc('ST'));
        if (Product::where('style_code', $code)->when($id, fn ($q) => $q->where('id', '!=', $id))->exists()) {
            throw ValidationException::withMessages(['style_code' => "Style code $code is already used."]);
        }
        $p = $id ? Product::findOrFail($id) : new Product;
        $max = Tenancy::shop()->max_products;
        if ($max && ($in['is_active'] ?? true) && ! ($p->exists && $p->is_active) && Product::where('is_active', true)->count() >= $max) {
            throw ValidationException::withMessages(['name' => "Your plan allows $max products. Take one off sale, or choose a bigger plan."]);
        }
        $p->fill(collect($in)->only(['name', 'gender', 'fabric', 'fit', 'season', 'weave', 'unit', 'hsn', 'tax_mode', 'tax_rate', 'description', 'is_active'])->all());
        $p->style_code = $code;
        $p->category_id = empty($in['category']) ? null : Category::firstOrCreate(['name' => trim($in['category'])])->id;
        $p->brand_id = empty($in['brand']) ? null : Brand::firstOrCreate(['name' => trim($in['brand'])])->id;
        $p->save();

        $keep = [];
        foreach ($in['variants'] as $row) {
            $size = trim($row['size']);
            $color = trim($row['color'] ?? '');
            if ($row['price'] > $row['mrp']) {
                throw ValidationException::withMessages(['variants' => "$size $color: the selling price is above the MRP."]);
            }
            $v = Variant::where('product_id', $p->id)
                ->where(fn ($q) => empty($row['id']) ? $q->where('size', $size)->where('color', $color) : $q->where('id', $row['id']))->first();
            $new = ! $v;
            $v ??= new Variant(['product_id' => $p->id, 'stock' => 0]);
            $barcode = trim($row['barcode'] ?? '') ?: ($v->barcode ?: Counter::barcode());
            if (Variant::where('barcode', $barcode)->when($v->id, fn ($q) => $q->where('id', '!=', $v->id))->exists()) {
                throw ValidationException::withMessages(['variants' => "Barcode $barcode is already on another item."]);
            }
            if (Variant::where('product_id', $p->id)->where('size', $size)->where('color', $color)->when($v->id, fn ($q) => $q->where('id', '!=', $v->id))->exists()) {
                throw ValidationException::withMessages(['variants' => "$size $color is listed twice."]);
            }
            $v->fill([
                'size' => $size, 'color' => $color, 'color_hex' => $row['color_hex'] ?? '#8A94A6', 'barcode' => $barcode,
                'mrp' => $row['mrp'], 'price' => $row['price'], 'reorder_level' => $row['reorder_level'] ?? 2, 'is_active' => true,
            ]);
            if (array_key_exists('cost', $row) && $row['cost'] !== null) {
                $v->cost = $row['cost'];
            }
            if ($new) {
                $base = strtoupper($code.'-'.Str::slug($color ?: 'std').'-'.Str::slug($size ?: 'free'));
                $base = substr($base, 0, 52);
                $v->sku = Variant::where('sku', $base)->exists() ? $base.'-'.Counter::next('sku') : $base;
            }
            $v->save();
            if ($new && ($row['stock'] ?? 0) > 0) {
                Stock::move($v->setRelation('product', $p), (float) $row['stock'], 'opening');
            }
            $keep[] = $v->id;
        }
        Variant::where('product_id', $p->id)->whereNotIn('id', $keep)->update(['is_active' => false]);
        Ledger::audit($id ? 'product changed' : 'product added', $p->style_code, $p->name);

        return $p->load('variants');
    }

    /** Rows from a spreadsheet: one row per size and colour, grouped by product name. */
    public function import(Request $r)
    {
        $in = $r->validate([
            'rows' => 'required|array|min:1|max:5000', 'rows.*.name' => 'required|string|max:160', 'rows.*.size' => 'nullable|string|max:20',
            'rows.*.color' => 'nullable|string|max:40', 'rows.*.color_hex' => 'nullable|string|max:7', 'rows.*.category' => 'nullable|string|max:80', 'rows.*.brand' => 'nullable|string|max:80',
            'rows.*.gender' => 'nullable|string|max:10', 'rows.*.fabric' => 'nullable|string|max:60', 'rows.*.hsn' => 'nullable|string|max:8',
            'rows.*.barcode' => 'nullable|string|max:40', 'rows.*.unit' => 'nullable|string|max:5',
            'rows.*.mrp' => 'required|numeric|min:0.01', 'rows.*.price' => 'nullable|numeric|min:0.01', 'rows.*.cost' => 'nullable|numeric|min:0', 'rows.*.stock' => 'nullable|numeric|min:0',
        ]);
        $made = DB::transaction(function () use ($in) {
            $n = 0;
            foreach (collect($in['rows'])->groupBy(fn ($x) => mb_strtolower(trim($x['name']))) as $rows) {
                $f = $rows[0];
                if (Product::where('name', trim($f['name']))->exists()) {
                    continue; // already there: importing the same file twice adds nothing
                }
                $unit = ($f['unit'] ?? '') === 'mtr' ? 'mtr' : 'pcs';
                $gender = strtolower($f['gender'] ?? '');
                $this->store([
                    'name' => trim($f['name']), 'category' => $f['category'] ?? null, 'brand' => $f['brand'] ?? null,
                    'gender' => in_array($gender, ['men', 'women', 'boys', 'girls']) ? $gender : 'unisex', 'fabric' => $f['fabric'] ?? null,
                    'weave' => 'plain', 'unit' => $unit, 'hsn' => $f['hsn'] ?? null, 'tax_mode' => $unit === 'mtr' ? 'fixed' : 'apparel', 'tax_rate' => 5,
                    'variants' => $rows->map(fn ($x) => [
                        'size' => trim($x['size'] ?? '') ?: 'Free', 'color' => $x['color'] ?? '', 'barcode' => $x['barcode'] ?? null,
                        'color_hex' => preg_match('/^#[0-9a-f]{6}$/i', $x['color_hex'] ?? '') ? $x['color_hex'] : '#8A94A6',
                        'mrp' => $x['mrp'], 'price' => $x['price'] ?? $x['mrp'], 'cost' => $x['cost'] ?? 0, 'stock' => $x['stock'] ?? 0,
                    ])->all(),
                ], null);
                $n++;
            }

            return $n;
        });

        return response()->json(['added' => $made]);
    }

    public function image(Request $r, int $id)
    {
        $r->validate(['image' => 'required|image|mimes:jpg,jpeg,png,webp|max:4096']);
        $p = Product::findOrFail($id);
        $name = Str::random(24).'.'.$r->file('image')->extension();
        $r->file('image')->storeAs('products', $name, 'local');
        if ($p->image) {
            Storage::disk('local')->delete('products/'.$p->image);
        }
        $p->update(['image' => $name]);

        return response()->json($p);
    }

    public function media(string $file)
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $file) && Storage::disk('local')->exists("products/$file"), 404);

        return Storage::disk('local')->response("products/$file", null, ['Cache-Control' => 'public, max-age=31536000, immutable']);
    }
}
