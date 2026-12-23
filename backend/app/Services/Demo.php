<?php

namespace App\Services;

use App\Models\Alteration;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Shift;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Variant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** A made-up shop with two months of trade, billed through the same code as real sales. */
class Demo
{
    private const C = [
        'White' => '#F4F2EC', 'Sky' => '#8FB8DE', 'Navy' => '#1F2F56', 'Black' => '#23252B', 'Maroon' => '#7B1E33', 'Olive' => '#6B7043',
        'Khaki' => '#B79F74', 'Indigo' => '#2F4A86', 'Rani pink' => '#C22367', 'Haldi' => '#E0A32E', 'Bottle green' => '#1E5A46', 'Peach' => '#F0B79B',
        'Grey' => '#8C929C', 'Red' => '#B4233C', 'Lavender' => '#A897CB', 'Mint' => '#A5D2BC', 'Rust' => '#A9502B', 'Cream' => '#EADFC6',
    ];

    // name, category, brand, gender, fabric, weave, hsn, mrp, price, cost, sizes, colours, unit
    private const P = [
        ['Oxford formal shirt', 'Shirts', 'Nakshatra', 'men', 'Cotton', 'plain', '6205', 1599, 1299, 720, 'S,M,L,XL,XXL', 'White,Sky,Lavender'],
        ['Gingham check shirt', 'Shirts', 'Nakshatra', 'men', 'Cotton', 'check', '6205', 1399, 1099, 610, 'S,M,L,XL', 'Navy,Maroon,Bottle green'],
        ['Linen half shirt', 'Shirts', 'Tana Bana', 'men', 'Linen', 'plain', '6205', 1899, 1549, 890, 'M,L,XL', 'Mint,Peach,White'],
        ['Slim stretch jeans', 'Jeans and trousers', 'Karkhana', 'men', 'Denim', 'twill', '6203', 2199, 1799, 980, '30,32,34,36,38', 'Indigo,Black,Grey'],
        ['Cotton chinos', 'Jeans and trousers', 'Karkhana', 'men', 'Cotton twill', 'twill', '6203', 1799, 1449, 790, '30,32,34,36', 'Khaki,Olive,Navy'],
        ['Round neck T-shirt', 'T-shirts', 'Karkhana', 'unisex', 'Cotton jersey', 'plain', '6109', 599, 449, 210, 'S,M,L,XL', 'White,Black,Haldi,Bottle green'],
        ['Striped polo', 'T-shirts', 'Karkhana', 'men', 'Pique', 'stripe', '6105', 999, 799, 390, 'M,L,XL', 'Navy,Red'],
        ['Chikan straight kurti', 'Kurtis and suits', 'Gulmohar', 'women', 'Cotton', 'print', '6204', 1499, 1199, 640, 'S,M,L,XL,XXL', 'White,Peach,Mint'],
        ['Block print kurti set', 'Kurtis and suits', 'Gulmohar', 'women', 'Cotton', 'print', '6204', 2799, 2299, 1250, 'S,M,L,XL', 'Indigo,Rust,Haldi'],
        ['Anarkali suit', 'Kurtis and suits', 'Gulmohar', 'women', 'Georgette', 'zari', '6204', 4999, 4299, 2450, 'M,L,XL', 'Rani pink,Bottle green'],
        ['Banarasi silk saree', 'Sarees', 'Kashi Bunkar', 'women', 'Silk', 'zari', '5007', 8999, 7499, 4600, 'Free', 'Maroon,Rani pink,Bottle green'],
        ['Cotton handloom saree', 'Sarees', 'Kashi Bunkar', 'women', 'Cotton', 'stripe', '5208', 2499, 1999, 1150, 'Free', 'Haldi,Indigo,Red'],
        ['Printed georgette saree', 'Sarees', 'Gulmohar', 'women', 'Georgette', 'print', '5407', 1799, 1399, 720, 'Free', 'Peach,Lavender,Mint'],
        ['Palazzo pants', 'Jeans and trousers', 'Gulmohar', 'women', 'Rayon', 'plain', '6204', 899, 699, 320, 'M,L,XL', 'Black,Cream,Maroon'],
        ['Silk blend kurta', 'Ethnic wear', 'Tana Bana', 'men', 'Silk blend', 'plain', '6211', 2499, 1999, 1080, 'M,L,XL,XXL', 'Cream,Maroon,Navy'],
        ['Nehru jacket', 'Ethnic wear', 'Tana Bana', 'men', 'Jute cotton', 'check', '6203', 2999, 2599, 1420, 'M,L,XL', 'Rust,Navy'],
        ['Embroidered sherwani', 'Ethnic wear', 'Tana Bana', 'men', 'Brocade', 'zari', '6203', 14999, 12999, 7800, '38,40,42', 'Cream,Maroon'],
        ['Kids dungaree', 'Kids', 'Chhotu', 'boys', 'Denim', 'twill', '6203', 1199, 949, 480, '2-3Y,4-5Y,6-7Y', 'Indigo,Red'],
        ['Girls lehenga choli', 'Kids', 'Chhotu', 'girls', 'Satin', 'zari', '6204', 2299, 1849, 960, '4-5Y,6-7Y,8-9Y', 'Rani pink,Haldi'],
        ['Woollen cardigan', 'Winter wear', 'Nakshatra', 'women', 'Wool blend', 'plain', '6110', 1999, 1699, 890, 'M,L,XL', 'Grey,Maroon,Bottle green'],
        ['Quilted jacket', 'Winter wear', 'Karkhana', 'men', 'Polyester', 'check', '6201', 3499, 2899, 1580, 'M,L,XL', 'Black,Olive'],
        ['Cotton shirting', 'Fabric by metre', 'Tana Bana', 'unisex', 'Cotton', 'stripe', '5208', 320, 280, 165, '58 in', 'White,Sky,Lavender', 'mtr'],
        ['Suiting terry wool', 'Fabric by metre', 'Tana Bana', 'men', 'Terry wool', 'twill', '5112', 980, 850, 520, '58 in', 'Navy,Grey,Black', 'mtr'],
        ['Cotton dupatta', 'Dupattas and stoles', 'Gulmohar', 'women', 'Cotton', 'print', '6214', 599, 449, 200, 'Free', 'Haldi,Rani pink,Indigo'],
    ];

    public static function owner(string $username, string $password, string $name = 'Owner'): User
    {
        return User::create(['name' => $name, 'username' => $username, 'password' => $password, 'role' => 'owner']);
    }

    public static function fill(): void
    {
        set_time_limit(600);
        mt_srand(1947);
        $owner = User::firstOrFail();
        $staff = [$owner];
        foreach ([['Priya Solanki', 'priya', 'manager', 0], ['Imran Shaikh', 'imran', 'cashier', 1], ['Neha Joshi', 'neha', 'cashier', 1]] as [$n, $u, $role, $pct]) {
            // Random passwords nobody knows: the owner sets real ones in Staff.
            $staff[] = User::create(['name' => $n, 'username' => $u, 'password' => Str::random(32), 'role' => $role, 'commission_pct' => $pct]);
        }
        Settings::put(['tagline' => 'Demo shop', 'address' => 'Cloth Market, Ahmedabad, Gujarat', 'phone' => '90000 00000', 'invoice_prefix' => 'TCH']);
        auth()->setUser($owner);
        $end = Carbon::now();
        $start = $end->copy()->subDays(60)->setTime(9, 30);
        try {
            Carbon::setTestNow($start);
            // One write to disk at the end instead of thousands: many times faster on an ordinary hard disk.
            DB::transaction(function () use ($start, $end, $staff) {
                self::stock();
                self::people();
                self::trade($start, $end, $staff);
            });
        } finally {
            Carbon::setTestNow();
        }
        Coupon::insert([
            ['code' => 'SHAADI500', 'type' => 'amt', 'value' => 500, 'min_bill' => 5000, 'max_discount' => null, 'ends_on' => $end->copy()->addDays(60)->toDateString(), 'created_at' => $end, 'updated_at' => $end],
            ['code' => 'NEW10', 'type' => 'pct', 'value' => 10, 'min_bill' => 1000, 'max_discount' => 300, 'ends_on' => null, 'created_at' => $end, 'updated_at' => $end],
        ]);
        auth()->forgetUser();
    }

    private static function stock(): void
    {
        foreach (self::P as $n => $row) {
            [$name, $cat, $brand, $gender, $fabric, $weave, $hsn, $mrp, $price, $cost, $sizes, $colors] = $row;
            $unit = $row[12] ?? 'pcs';
            $p = Product::create([
                'name' => $name, 'style_code' => Counter::doc('ST'), 'category_id' => Category::firstOrCreate(['name' => $cat], ['sort' => $n])->id,
                'brand_id' => Brand::firstOrCreate(['name' => $brand])->id, 'gender' => $gender, 'fabric' => $fabric, 'weave' => $weave, 'unit' => $unit,
                'hsn' => $hsn, 'tax_mode' => $cat === 'Sarees' || $unit === 'mtr' ? 'fixed' : 'apparel', 'tax_rate' => 5,
            ]);
            foreach (explode(',', $colors) as $color) {
                foreach (explode(',', $sizes) as $size) {
                    $v = Variant::create([
                        'product_id' => $p->id, 'size' => $size, 'color' => $color, 'color_hex' => self::C[$color], 'mrp' => $mrp, 'price' => $price, 'cost' => $cost,
                        'sku' => strtoupper($p->style_code.'-'.Str::slug($color).'-'.Str::slug($size)), 'barcode' => Counter::barcode(), 'reorder_level' => $unit === 'mtr' ? 15 : 2,
                    ]);
                    Stock::move($v->setRelation('product', $p), $unit === 'mtr' ? mt_rand(120, 200) : (mt_rand(0, 14) === 0 ? mt_rand(1, 2) : ($price > 5000 ? mt_rand(5, 9) : mt_rand(10, 20))), 'opening');
                }
            }
        }
        foreach ([['Kashi Weaves', '9000000101', 24500], ['Surat Textile Traders', '9000000102', 0], ['Tiruppur Knits', '9000000103', 11800]] as [$n, $ph, $bal]) {
            Supplier::create(['name' => $n, 'phone' => $ph, 'balance' => $bal]);
        }
    }

    private static function people(): void
    {
        $names = ['Asha Patel', 'Ravi Mehta', 'Sunita Sharma', 'Farhan Qureshi', 'Kavita Desai', 'Manoj Yadav', 'Pooja Nair', 'Harpreet Kaur', 'Deepak Rathod', 'Meena Iyer', 'Salim Pathan', 'Jyoti Verma', 'Nikhil Shah', 'Rekha Chauhan'];
        foreach ($names as $i => $name) {
            Customer::create(['name' => $name, 'phone' => '90000010'.str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'credit_limit' => 10000,
                'measurements' => $i % 3 === 0 ? ['chest' => (string) mt_rand(36, 44), 'waist' => (string) mt_rand(28, 38), 'length' => (string) mt_rand(38, 44)] : null]);
        }
    }

    private static function trade(Carbon $start, Carbon $end, array $staff): void
    {
        $customers = Customer::pluck('id')->all();
        $s = Settings::all();
        for ($day = $start->copy()->addDay(); $day->lte($end); $day->addDay()) {
            $cashier = $staff[mt_rand(1, 3)];
            $today = $day->isSameDay($end);
            if ($today) {
                $cashier = $staff[0];
            }
            Carbon::setTestNow($day->copy()->setTime(0, 0)->max($day->copy()->setTime(10, 0)->min($end)));
            auth()->setUser($cashier);
            $shift = Shift::create(['user_id' => $cashier->id, 'opened_at' => now(), 'opening_cash' => 2000]);
            $n = mt_rand(4, 7) + ($day->isWeekend() ? 4 : 0);
            $openMins = $today ? max(5, (int) now()->diffInMinutes($end)) : 11 * 60;
            $times = [];
            for ($i = 0; $i < $n; $i++) {
                $times[] = mt_rand(1, $openMins);
            }
            sort($times);
            $base = now()->copy();
            foreach ($times as $mins) {
                Carbon::setTestNow($base->copy()->addMinutes($mins)->min($end));
                self::sell($customers, $staff, $s);
            }
            if (! $today) {
                $shift->update(['closed_at' => $day->copy()->setTime(21, 30), 'expected_cash' => $shift->expectedCash(), 'counted_cash' => $shift->expectedCash() - (mt_rand(0, 6) === 0 ? 20 : 0)]);
            }
            if ($day->day === 1) {
                foreach (['Rent' => 18000, 'Electricity' => 3650] as $cat => $amt) {
                    Expense::create(['category' => $cat, 'amount' => $amt, 'method' => 'bank', 'spent_on' => $day->toDateString(), 'user_id' => $staff[0]->id]);
                }
            }
        }
        Carbon::setTestNow($end);
        auth()->setUser($staff[0]);
        foreach ([['Silk blend kurta', 'Sleeve 1 inch short', 0, 'ready', 80], ['Slim stretch jeans', 'Length 38 inch, keep original hem', 1, 'stitching', 60], ['Anarkali suit', 'Waist fitting, add side margin', 3, 'pending', 150]] as $i => [$g, $w, $d, $st, $ch]) {
            Alteration::create(['ticket_no' => Counter::doc('AL'), 'customer_id' => $customers[$i * 3], 'garment' => $g, 'work' => $w, 'due_on' => $end->copy()->addDays($d)->toDateString(), 'status' => $st, 'charge' => $ch, 'tailor' => 'Yusuf Master', 'user_id' => $staff[0]->id]);
        }
    }

    private static function sell(array $customers, array $staff, array $s): void
    {
        $k = [1, 1, 1, 2, 2, 3][mt_rand(0, 5)];
        $pick = DB::table('variants as v')->join('products as p', 'p.id', 'v.product_id')->where('v.stock', '>', 4)
            ->where('v.price', '<', mt_rand(0, 9) === 0 ? 99999 : 3000)->get(['v.id', 'v.price', 'p.unit', 'p.tax_mode', 'p.tax_rate']);
        $items = $lines = [];
        for ($i = 0; $i < $k; $i++) {
            $v = $pick[mt_rand(0, count($pick) - 1)];
            if (isset($items[$v->id])) {
                continue;
            }
            $qty = $v->unit === 'mtr' ? mt_rand(4, 12) / 4 : 1;
            $items[$v->id] = ['variant_id' => $v->id, 'qty' => $qty, 'disc_type' => 'pct', 'disc_value' => mt_rand(0, 4) === 0 ? 10 : 0];
            $lines[] = (array) $v + $items[$v->id];
        }
        $total = Bill::compute($lines, ['settings' => $s])['total'] / 100;
        $customer = mt_rand(0, 9) < 6 ? $customers[mt_rand(0, count($customers) - 1)] : null;
        $m = mt_rand(0, 9);
        $method = $m < 4 ? 'upi' : ($m < 8 ? 'cash' : 'card');
        $credit = $customer && $total < 2500 && mt_rand(0, 11) === 0 && DB::table('customers')->where('id', $customer)->value('due') < 4000;
        SaleService::create([
            'client_uuid' => (string) Str::uuid(), 'expected_total' => $total, 'items' => array_values($items), 'customer_id' => $customer,
            'salesperson_id' => $staff[mt_rand(1, 3)]->id, 'payments' => [['method' => $method, 'amount' => $credit ? round($total / 2) : $total]],
        ]);
    }
}
