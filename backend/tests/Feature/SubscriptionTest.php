<?php

namespace Tests\Feature;

use App\Models\Platform\Admin;
use App\Models\Platform\Plan;
use App\Models\Platform\Setting;
use App\Models\Platform\Shop;
use App\Models\Platform\SubscriptionPayment;
use App\Models\User;
use App\Services\Tenancy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SubscriptionTest extends TestCase
{
    use OneShop, RefreshDatabase;

    private User $owner;

    private User $cashier;

    private string $adminToken;

    protected function setUp(): void
    {
        parent::setUp();
        Admin::create(['name' => 'A', 'username' => 'boss', 'password' => 'boss12345']);
        $this->openShop();
        $this->owner = User::create(['name' => 'O', 'username' => 'o', 'password' => 'secret1', 'role' => 'owner']);
        $this->cashier = User::create(['name' => 'C', 'username' => 'c', 'password' => 'secret1', 'role' => 'cashier']);
        $this->adminToken = '';
    }

    private function admin(): static
    {
        Tenancy::leave(); // a new request starts outside every shop
        $this->flushLogin();
        $this->adminToken = $this->adminToken ?: $this->postJson('/api/admin/login', ['username' => 'boss', 'password' => 'boss12345'])->assertOk()->getCookie('thaan_admin', false)->getValue();

        return $this->withCredentials()->withUnencryptedCookie('thaan_admin', $this->adminToken);
    }

    private function owner(): static
    {
        Tenancy::use($this->shop);
        $this->loginAs($this->owner);

        return $this;
    }

    private function pro(): Plan
    {
        return Plan::where('name', 'Pro')->first();
    }

    private function terms(array $x = []): array
    {
        return $x + ['days' => 30, 'features' => ['reports'], 'max_staff' => 3, 'max_products' => 100];
    }

    public function test_shop_pays_admin_approves_and_decides_the_permissions(): void
    {
        $this->shop->update(['expires_on' => null, 'features' => [], 'is_trial' => false]);
        $this->owner()->getJson('/api/catalog')->assertStatus(402)->assertJsonPath('code', 'pending');
        $pay = $this->postJson('/api/subscription/pay', ['plan_id' => $this->pro()->id, 'utr' => '4123 4567 8901'])->assertCreated();
        $this->assertEquals(['412345678901', 999.0], [$pay['utr'], $pay['amount']]);
        $this->getJson('/api/me')->assertJsonPath('subscription.waiting', true);
        $this->getJson('/api/catalog')->assertStatus(402); // paying alone opens nothing

        $this->admin()->getJson('/api/admin/payments?status=pending')->assertJsonPath('data.0.utr', '412345678901');
        $this->postJson("/api/admin/payments/{$pay['id']}/approve", $this->terms())->assertOk();
        $this->postJson("/api/admin/payments/{$pay['id']}/approve", $this->terms())->assertUnprocessable(); // second tap adds no days

        $me = $this->owner()->getJson('/api/me')->assertOk()->json('subscription');
        $this->assertEquals(['active', 30, ['reports']], [$me['state'], $me['days_left'], $me['features']]);
        $this->getJson('/api/catalog')->assertOk();
        $this->getJson('/api/reports/sales')->assertOk();
        $this->getJson('/api/purchases')->assertStatus(402)->assertJsonPath('code', 'feature');
    }

    public function test_paying_early_keeps_the_days_left(): void
    {
        $id = $this->owner()->postJson('/api/subscription/pay', ['plan_id' => $this->pro()->id, 'utr' => '412345678902'])->json('id');
        $this->admin()->postJson("/api/admin/payments/$id/approve", $this->terms(['days' => 365]))->assertOk();
        $this->assertEquals(395, $this->shop->fresh()->daysLeft());
    }

    public function test_one_bank_reference_works_once(): void
    {
        $body = ['plan_id' => $this->pro()->id, 'utr' => '412345678903'];
        $id = $this->owner()->postJson('/api/subscription/pay', $body)->assertCreated()->json('id');
        $this->postJson('/api/subscription/pay', ['utr' => '999999999999'] + $body)->assertUnprocessable(); // one at a time
        $this->admin()->postJson("/api/admin/payments/$id/approve", $this->terms())->assertOk();
        $this->owner()->postJson('/api/subscription/pay', $body)->assertJsonValidationErrors('utr');
    }

    public function test_reject_tells_why_and_allows_another_try(): void
    {
        $body = ['plan_id' => $this->pro()->id, 'utr' => '412345678904'];
        $id = $this->owner()->postJson('/api/subscription/pay', $body)->json('id');
        $this->admin()->postJson("/api/admin/payments/$id/reject", ['reason' => 'Money not received'])->assertOk();
        $this->owner()->getJson('/api/subscription')->assertJsonPath('payments.0.reason', 'Money not received')->assertJsonPath('subscription.days_left', 30);
        $this->postJson('/api/subscription/pay', $body)->assertCreated();
    }

    public function test_after_the_last_day_shop_can_look_but_not_bill(): void
    {
        Setting::put(['grace_days' => 3]);
        $this->shop->update(['expires_on' => today()->subDays(3)->toDateString()]);
        $this->owner()->postJson('/api/shift/open', ['opening_cash' => 5])->assertOk(); // grace
        $this->shop->update(['expires_on' => today()->subDays(4)->toDateString()]);
        $this->getJson('/api/sales')->assertOk();
        $this->postJson('/api/customers', ['name' => 'A', 'phone' => '9876543210'])->assertStatus(402)->assertJsonPath('code', 'expired');
        $this->postJson('/api/shift/close', ['counted_cash' => 5])->assertOk();
        $this->getJson('/api/subscription')->assertOk();
    }

    public function test_block_stops_at_once_and_limits_hold(): void
    {
        $this->shop->update(['max_staff' => 2, 'max_products' => 1]);
        $staff = ['name' => 'N', 'username' => 'n', 'password' => 'secret1', 'role' => 'cashier'];
        $this->owner()->postJson('/api/users', $staff)->assertJsonValidationErrors('name');
        $p = ['gender' => 'men', 'weave' => 'plain', 'unit' => 'pcs', 'tax_mode' => 'apparel', 'variants' => [['size' => 'M', 'mrp' => 10, 'price' => 10]]];
        $one = $this->postJson('/api/products', ['name' => 'A'] + $p)->assertCreated()->json();
        $this->postJson('/api/products', ['name' => 'B'] + $p)->assertUnprocessable();
        $this->putJson("/api/products/{$one['id']}", ['name' => 'A2', 'variants' => [['id' => $one['variants'][0]['id'], 'size' => 'M', 'mrp' => 10, 'price' => 9]]] + $p)->assertOk();
        $this->postJson('/api/products/import', ['rows' => [['name' => 'C', 'mrp' => 5]]])->assertUnprocessable();

        $this->admin()->putJson("/api/admin/shops/{$this->shop->id}", ['is_blocked' => true, 'block_reason' => 'Payment came back'])->assertOk();
        $this->shop->refresh();
        $this->owner()->getJson('/api/sales')->assertStatus(402)->assertJsonPath('code', 'blocked');
        $this->getJson('/api/me')->assertJsonPath('subscription.block_reason', 'Payment came back');
    }

    public function test_shop_and_admin_doors_are_separate(): void
    {
        $this->owner();
        foreach (['overview', 'payments', 'shops', 'plans', 'me'] as $u) {
            $this->getJson("/api/admin/$u")->assertUnauthorized();
        }
        $this->putJson('/api/admin/settings', ['upi_id' => 'thief@bank'])->assertUnauthorized();
        $this->loginAs($this->cashier);
        $this->postJson('/api/subscription/pay', ['plan_id' => $this->pro()->id, 'utr' => '412345678905'])->assertForbidden();
        $this->admin()->getJson('/api/sales')->assertUnauthorized();
    }

    public function test_admin_settings_qr_grant_and_pages(): void
    {
        Storage::fake('local');
        $this->admin()->putJson('/api/admin/settings', ['upi_id' => 'kamal@upi', 'phone' => '9876543210', 'trial_days' => 14])->assertOk();
        $qr = $this->postJson('/api/admin/settings/qr', ['image' => UploadedFile::fake()->image('qr.png', 300, 300)])->assertOk()->json('qr_image');
        $this->get("/api/media/platform/$qr")->assertOk();
        $this->get('/api/media/platform/'.str_repeat('a', 24).'.png')->assertNotFound();
        $this->postJson("/api/admin/shops/{$this->shop->id}/grant", $this->terms(['plan_id' => $this->pro()->id, 'method' => 'cash', 'amount' => 800]))->assertOk();
        $this->assertEquals(60, $this->shop->fresh()->daysLeft());
        $this->getJson('/api/admin/overview')->assertOk()->assertJsonPath('this_month', 800);
        $this->getJson("/api/admin/shops/{$this->shop->id}")->assertOk()->assertJsonPath('usage.staff', 2);
        foreach (['active', 'trial', 'expired', 'pending', 'blocked'] as $f) {
            $this->getJson("/api/admin/shops?filter=$f")->assertOk()->assertJsonCount($f === 'active' ? 1 : 0, 'data');
        }
        $this->postJson("/api/admin/shops/{$this->shop->id}/password", ['username' => 'o', 'password' => 'newpass1'])->assertOk();
        Tenancy::leave();
        $this->flushLogin();
        $this->postJson('/api/login', ['shop' => 'test-shop', 'username' => 'o', 'password' => 'newpass1'])->assertOk()->assertJsonPath('subscription.support.phone', '9876543210');
    }

    public function test_two_shops_never_see_each_other(): void
    {
        $body = fn ($n, $ph) => ['shop_name' => $n, 'name' => 'X', 'phone' => $ph, 'username' => 'same', 'password' => 'secret1'];
        Tenancy::leave();
        $made = [];
        try {
            $r = $this->postJson('/api/signup', $body('Asha Silks', '9811111111'))->assertOk()->assertJsonPath('subscription.state', 'trial');
            $a = $r->getCookie('thaan_token', false)->getValue();
            $made[] = Shop::where('phone', '9811111111')->first();
            $this->withCredentials()->withUnencryptedCookie('thaan_token', $a)->postJson('/api/customers', ['name' => 'Secret', 'phone' => '9876500000'])->assertCreated();
            $this->flushLogin();
            Tenancy::leave();
            $this->postJson('/api/signup', $body('Asha Silks', '9811111111'))->assertJsonValidationErrors('phone');
            $r = $this->postJson('/api/signup', $body('Asha Silks', '9822222222'))->assertOk();
            $made[] = $b = Shop::where('phone', '9822222222')->first();
            $this->assertNotEquals('asha-silks', $b->code);
            $this->flushLogin();
            $this->withCredentials()->withUnencryptedCookie('thaan_token', $r->getCookie('thaan_token', false)->getValue())->getJson('/api/customers')->assertOk()->assertJsonPath('total', 0);
            // The first shop's token, pointed at the second shop
            $this->flushLogin();
            $this->withUnencryptedCookie('thaan_token', $b->id.':'.explode(':', $a, 2)[1])->getJson('/api/customers')->assertUnauthorized();
        } finally {
            foreach (array_filter($made) as $s) {
                DB::connection('provision')->statement("DROP DATABASE `{$s->db_name}`");
            }
        }
        $this->assertSame(0, SubscriptionPayment::count());
    }
}
