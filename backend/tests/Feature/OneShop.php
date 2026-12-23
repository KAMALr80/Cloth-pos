<?php

namespace Tests\Feature;

use App\Models\Platform\Shop;
use App\Models\User;
use App\Services\Tenancy;
use Illuminate\Support\Facades\DB;

/** One ready shop database for all tests. Each test runs in a transaction that is taken back. */
trait OneShop
{
    protected Shop $shop;

    private static bool $built = false;

    protected function openShop(): void
    {
        $db = 'clothpos_test_shop_main';
        $this->shop = Shop::create(['code' => 'test-shop', 'db_name' => $db, 'name' => 'Test', 'owner_name' => 'O', 'phone' => '9000000000', 'plan_name' => 'Pro', 'expires_on' => today()->addDays(30)->toDateString(), 'features' => Shop::FEATURES]);
        if (! self::$built) {
            DB::connection('provision')->statement("DROP DATABASE IF EXISTS `$db`");
            DB::connection('provision')->statement("CREATE DATABASE `$db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            Tenancy::migrate($this->shop);
            self::$built = true;
        }
        Tenancy::use($this->shop);
        DB::connection('tenant')->beginTransaction();
        $this->beforeApplicationDestroyed(function () {
            DB::connection('tenant')->rollBack();
            Tenancy::leave();
        });
    }

    protected function flushLogin(): void
    {
        $this->app['auth']->forgetGuards();
        $this->defaultCookies = $this->unencryptedCookies = [];
    }

    /** With a real token in a real cookie, through the same door as a browser. */
    protected function loginAs(User $u): void
    {
        $this->flushLogin();
        $this->withCredentials()->withUnencryptedCookie('thaan_token', $this->shop->id.':'.$u->createToken('t')->plainTextToken);
    }
}
