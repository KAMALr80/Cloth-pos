<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Product;
use App\Models\Shift;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Variant;
use App\Services\Bill;
use App\Services\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Runs on a real MySQL database (clothpos_test), the same engine as the shop. */
class ShopTest extends TestCase
{
    use OneShop, RefreshDatabase;

    private User $owner;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->openShop();
        $this->owner = User::create(['name' => 'O', 'username' => 'o', 'password' => 'secret1', 'role' => 'owner']);
        $this->cashier = User::create(['name' => 'C', 'username' => 'c', 'password' => 'secret1', 'role' => 'cashier']);
    }

    private function as(User $u, bool $register = true): void
    {
        $this->loginAs($u);
        if ($register && ! Shift::openFor($u->id)) {
            $this->postJson('/api/shift/open', ['opening_cash' => 1000])->assertOk();
        }
    }

    private function piece(float $price = 1000, float $stock = 10, array $p = [], float $cost = 500): Variant
    {
        $prod = Product::create($p + ['name' => 'Shirt '.Str::random(4), 'style_code' => Str::random(8), 'gender' => 'men']);

        return Variant::create(['product_id' => $prod->id, 'size' => 'M', 'color' => 'Red', 'sku' => Str::random(10), 'barcode' => Str::random(12), 'mrp' => $price, 'price' => $price, 'cost' => $cost, 'stock' => $stock])->fresh();
    }

    private function bill(array $items, float $total, array $more = [])
    {
        return $this->postJson('/api/sales', $more + ['client_uuid' => (string) Str::uuid(), 'items' => $items, 'expected_total' => $total, 'payments' => [['method' => 'cash', 'amount' => $total]]]);
    }

    private function customer(array $x = []): Customer
    {
        return Customer::create($x + ['name' => 'Asha', 'phone' => (string) mt_rand(7000000000, 7999999999), 'credit_limit' => 5000])->fresh();
    }

    public function test_sale_takes_stock_and_gives_change(): void
    {
        $this->as($this->cashier);
        $v = $this->piece(1049.50);
        $r = $this->bill([['variant_id' => $v->id, 'qty' => 2]], 2099, ['payments' => [['method' => 'upi', 'amount' => 99], ['method' => 'cash', 'amount' => 2500]]])->assertCreated();
        $this->assertEquals(500, $r['change_given']);
        $this->assertEquals(8, $v->fresh()->stock);
        $this->assertEqualsWithDelta(2099, $r['taxable'] + $r['cgst'] + $r['sgst'], 0.001);
        $this->assertEquals(1000 + 2000, $this->getJson('/api/shift')->json('summary.expected_cash'));
    }

    public function test_gst_slab_is_chosen_per_piece_after_discount(): void
    {
        $s = Settings::all();
        $line = fn ($price, $qty = 1, $d = 0) => ['price' => $price, 'qty' => $qty, 'disc_type' => 'pct', 'disc_value' => $d, 'tax_mode' => 'apparel', 'tax_rate' => 5];
        $rate = fn ($l, $o = []) => Bill::compute([$l], $o + ['settings' => $s])['rows'][0]['rate'];
        $this->assertEquals(5, $rate($line(2625)));        // exactly 2500 + 5%
        $this->assertEquals(18, $rate($line(2626)));
        $this->assertEquals(5, $rate($line(2000, 3)));     // value per piece, not per line
        $this->assertEquals(5, $rate($line(3000, 1, 20)));
        $this->assertEquals(5, $rate($line(3000), ['disc_type' => 'amt', 'disc_value' => 500]));
        $this->assertEquals(5, $rate(['tax_mode' => 'fixed'] + $line(9000)));
    }

    public function test_bill_discount_is_spread_without_losing_a_paisa(): void
    {
        $lines = array_map(fn ($p) => ['price' => $p, 'qty' => 1, 'tax_mode' => 'apparel', 'tax_rate' => 5], [333.33, 333.33, 333.34, 99.99]);
        $b = Bill::compute($lines, ['disc_type' => 'amt', 'disc_value' => 100, 'settings' => ['round_off' => false] + Settings::all()]);
        $this->assertSame(99999, $b['total']);
        $this->assertSame(10000, array_sum(array_column($b['rows'], 'share')));
        $this->assertSame($b['total'], $b['taxable'] + $b['cgst'] + $b['sgst']);
    }

    public function test_cannot_oversell_even_when_split_over_lines(): void
    {
        $this->as($this->cashier);
        $v = $this->piece(100, 3);
        $this->bill([['variant_id' => $v->id, 'qty' => 2], ['variant_id' => $v->id, 'qty' => 2]], 400)->assertUnprocessable()->assertJsonValidationErrors('stock');
        $this->assertEquals(3, $v->fresh()->stock);
        $this->assertDatabaseCount('sales', 0);
    }

    public function test_same_bill_sent_twice_is_saved_once(): void
    {
        $this->as($this->cashier);
        $v = $this->piece();
        $id = ['client_uuid' => (string) Str::uuid()];
        $a = $this->bill([['variant_id' => $v->id, 'qty' => 1]], 1000, $id)->json('id');
        $this->assertEquals($a, $this->bill([['variant_id' => $v->id, 'qty' => 1]], 1000, $id)->json('id'));
        $this->assertEquals(9, $v->fresh()->stock);
        $this->bill([['variant_id' => $v->id, 'qty' => 2]], 2000, $id)->assertJsonValidationErrors('saved'); // changed after it was saved
    }

    public function test_cashier_limits(): void
    {
        $this->as($this->cashier);
        $v = $this->piece();
        // a price sent by a cashier is ignored
        $this->bill([['variant_id' => $v->id, 'qty' => 1, 'price' => 1]], 1)->assertJsonValidationErrors('expected_total');
        $this->bill([['variant_id' => $v->id, 'qty' => 1, 'disc_type' => 'pct', 'disc_value' => 30]], 700)->assertJsonValidationErrors('discount');
        foreach (['/api/purchases', '/api/reports/sales', '/api/users', '/api/stock'] as $url) {
            $this->getJson($url)->assertForbidden();
        }
        $this->assertArrayNotHasKey('cost', $this->getJson('/api/catalog')->json('0.variants.0'));
        $this->assertArrayNotHasKey('cost', $this->getJson('/api/products')->json('data.0.variants.0'));
        $this->as($this->owner);
        $this->bill([['variant_id' => $v->id, 'qty' => 1, 'price' => 800]], 800)->assertCreated();
    }

    public function test_register_must_be_open(): void
    {
        $this->as($this->cashier, false);
        $this->bill([['variant_id' => $this->piece()->id, 'qty' => 1]], 1000)->assertJsonValidationErrors('shift');
    }

    public function test_udhaar_limit_receipt_and_points(): void
    {
        $this->as($this->cashier);
        $c = $this->customer(['credit_limit' => 1500, 'points' => 100]);
        $v = $this->piece();
        $item = [['variant_id' => $v->id, 'qty' => 1]];
        $this->bill($item, 1000, ['payments' => []])->assertJsonValidationErrors('payments'); // walk-in
        $this->bill($item, 900, ['customer_id' => $c->id, 'points' => 100, 'payments' => []])->assertCreated();
        $this->assertEquals(900, $c->fresh()->due);
        $this->assertEquals(9, $c->fresh()->points);
        $this->bill($item, 1000, ['customer_id' => $c->id, 'payments' => []])->assertJsonValidationErrors('payments'); // over the limit
        $this->postJson("/api/customers/{$c->id}/receive", ['amount' => 901, 'method' => 'cash'])->assertUnprocessable();
        $this->postJson("/api/customers/{$c->id}/receive", ['amount' => 900, 'method' => 'cash'])->assertOk();
        $this->assertDatabaseHas('sales', ['customer_id' => $c->id, 'due' => 0, 'paid' => 900]);
    }

    public function test_part_returns_add_up_and_credit_note_pays_next_bill(): void
    {
        $this->as($this->owner);
        $v = $this->piece(333.33, 10);
        $sale = $this->bill([['variant_id' => $v->id, 'qty' => 3]], 900, ['disc_type' => 'amt', 'disc_value' => 100])->assertCreated()->json();
        $item = $sale['items'][0]['id'];
        $sum = 0;
        for ($i = 0; $i < 3; $i++) {
            $ret = $this->postJson("/api/sales/{$sale['id']}/return", ['items' => [['sale_item_id' => $item, 'qty' => 1]], 'method' => 'credit_note'])->assertCreated();
            $sum += $ret['total'];
        }
        $this->assertEquals(900, $sum);
        $this->assertEquals(10, $v->fresh()->stock);
        $this->postJson("/api/sales/{$sale['id']}/return", ['items' => [['sale_item_id' => $item, 'qty' => 1]], 'method' => 'cash'])->assertUnprocessable();
        $pay = fn ($amt) => ['payments' => [['method' => 'credit_note', 'amount' => $amt, 'reference' => $ret['credit_note_code']], ['method' => 'cash', 'amount' => 333 - $amt]]];
        $this->bill([['variant_id' => $v->id, 'qty' => 1]], 333, $pay(300))->assertCreated();
        $this->bill([['variant_id' => $v->id, 'qty' => 1]], 333, $pay(300))->assertUnprocessable();
    }

    public function test_return_clears_due_before_paying_out(): void
    {
        $this->as($this->owner);
        $c = $this->customer();
        $v = $this->piece();
        $sale = $this->bill([['variant_id' => $v->id, 'qty' => 1]], 1000, ['customer_id' => $c->id, 'payments' => [['method' => 'cash', 'amount' => 400]]])->json();
        $r = $this->postJson("/api/sales/{$sale['id']}/return", ['items' => [['sale_item_id' => $sale['items'][0]['id'], 'qty' => 1]], 'method' => 'cash'])->assertCreated();
        $this->assertEquals([600, 400], [$r['due_adjusted'], $r['refund']]);
        $this->assertEquals(0, $c->fresh()->due);
        $this->assertEquals(0, $c->fresh()->points);
        $this->assertEquals(1000, $this->getJson('/api/shift')->json('summary.expected_cash'));
    }

    public function test_cashier_cannot_pay_cash_back(): void
    {
        $this->as($this->cashier);
        $sale = $this->bill([['variant_id' => $this->piece()->id, 'qty' => 1]], 1000)->json();
        $body = ['items' => [['sale_item_id' => $sale['items'][0]['id'], 'qty' => 1]], 'method' => 'cash'];
        $this->postJson("/api/sales/{$sale['id']}/return", $body)->assertJsonValidationErrors('method');
        $this->postJson("/api/sales/{$sale['id']}/return", ['method' => 'credit_note'] + $body)->assertCreated();
    }

    public function test_cloth_by_metre(): void
    {
        $this->as($this->cashier);
        $v = $this->piece(280, 20, ['unit' => 'mtr', 'tax_mode' => 'fixed', 'tax_rate' => 5]);
        $this->bill([['variant_id' => $v->id, 'qty' => 2.25]], 630)->assertCreated();
        $this->assertEquals(17.75, $v->fresh()->stock);
        $this->bill([['variant_id' => $this->piece(100)->id, 'qty' => 1.5]], 150)->assertUnprocessable();
    }

    public function test_purchase_moves_average_cost_and_supplier_balance(): void
    {
        $this->as($this->owner);
        $v = $this->piece(1000, 10, [], 500);
        $s = Supplier::create(['name' => 'S']);
        $this->postJson('/api/purchases', ['supplier_id' => $s->id, 'bill_date' => '2026-12-01', 'paid' => 300, 'method' => 'cash', 'items' => [['variant_id' => $v->id, 'qty' => 10, 'cost' => 600, 'tax_rate' => 5]]])->assertCreated();
        $this->assertEquals([20, 550], [$v->fresh()->stock, $v->fresh()->cost]);
        $this->assertEquals(6000, $s->fresh()->balance);
    }

    public function test_product_matrix_barcodes_and_edit(): void
    {
        $this->as($this->owner);
        $rows = [];
        foreach (['S', 'M'] as $z) {
            foreach (['Red', 'Blue'] as $c) {
                $rows[] = ['size' => $z, 'color' => $c, 'mrp' => 999, 'price' => 799, 'cost' => 400, 'stock' => 5];
            }
        }
        $body = ['name' => 'Kurta', 'gender' => 'men', 'weave' => 'plain', 'unit' => 'pcs', 'tax_mode' => 'apparel', 'category' => 'Ethnic', 'variants' => $rows];
        $p = $this->postJson('/api/products', $body)->assertCreated()->json();
        $this->assertCount(4, array_unique(array_column($p['variants'], 'barcode')));
        $this->assertMatchesRegularExpression('/^20\d{11}$/', $p['variants'][0]['barcode']);
        $keep = $p['variants'][0];
        $this->putJson("/api/products/{$p['id']}", ['variants' => [['id' => $keep['id'], 'size' => 'S', 'color' => 'Red', 'mrp' => 999, 'price' => 699, 'stock' => 99]]] + $body)->assertOk();
        $this->assertEquals(5, Variant::find($keep['id'])->stock); // stock only moves through stock screens
        $this->assertEquals(1, Variant::where('is_active', true)->count());
        $this->postJson('/api/products', ['variants' => [['price' => 1200] + $rows[0]]] + $body)->assertUnprocessable();
    }

    public function test_import_stock_count_and_reports(): void
    {
        $this->as($this->owner);
        $rows = [['name' => 'Tee', 'size' => 'M', 'color' => 'Red', 'mrp' => 500, 'stock' => 4], ['name' => 'tee', 'size' => 'L', 'color' => 'Red', 'mrp' => 500, 'stock' => 4]];
        $this->postJson('/api/products/import', ['rows' => $rows])->assertJson(['added' => 1]);
        $this->postJson('/api/products/import', ['rows' => $rows])->assertJson(['added' => 0]);
        $v = Variant::first();
        $this->postJson('/api/stock/count', ['items' => [['variant_id' => $v->id, 'qty' => 3]]])->assertJson(['changed' => 1]);
        $sale = $this->bill([['variant_id' => $v->id, 'qty' => 2]], 1000)->json();
        $this->postJson("/api/sales/{$sale['id']}/return", ['items' => [['sale_item_id' => $sale['items'][0]['id'], 'qty' => 1]], 'method' => 'cash'])->assertCreated();
        $g = $this->getJson('/api/reports/gst')->assertOk()->json('rates.0');
        $this->assertEquals([1, 500], [$g['qty'], $g['total']]);
        foreach (['sales', 'items', 'staff', 'stock'] as $n) {
            $this->getJson("/api/reports/$n")->assertOk();
        }
        $this->getJson('/api/home')->assertOk()->assertJsonPath('today.bills', 1);
    }

    public function test_login_needs_the_right_shop_and_password(): void
    {
        $this->getJson('/api/me')->assertUnauthorized();
        $this->postJson('/api/login', ['shop' => 'test-shop', 'username' => 'o', 'password' => 'bad'])->assertUnprocessable();
        $this->postJson('/api/login', ['shop' => 'other', 'username' => 'o', 'password' => 'secret1'])->assertUnprocessable();
        $token = $this->postJson('/api/login', ['shop' => 'Test-Shop', 'username' => 'o', 'password' => 'secret1'])->assertOk()->getCookie('thaan_token', false)->getValue();
        $this->flushLogin();
        $this->withCredentials()->withUnencryptedCookie('thaan_token', $token)->getJson('/api/me')->assertOk()->assertJsonPath('user.username', 'o');
    }
}
