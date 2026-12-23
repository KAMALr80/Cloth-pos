<?php

namespace App\Services;

use App\Models\Platform\Setting;
use App\Models\Platform\Shop;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Every shop has its own MySQL database. Once use() has run, all shop code works on that database alone,
 * so a forgotten filter in a query can never show one shop's data to another.
 */
class Tenancy
{
    private static ?Shop $shop = null;

    public static function shop(): ?Shop
    {
        return self::$shop;
    }

    public static function use(Shop $shop): void
    {
        self::$shop = $shop;
        if (config('database.connections.tenant.database') !== $shop->db_name) {
            config(['database.connections.tenant.database' => $shop->db_name]);
            DB::purge('tenant');
        }
        DB::setDefaultConnection('tenant');
    }

    public static function leave(): void
    {
        self::$shop = null;
        DB::setDefaultConnection('mysql');
    }

    /** Run something inside a shop's database and come back, whatever happens. */
    public static function within(Shop $shop, callable $do): mixed
    {
        $before = self::$shop;
        self::use($shop);
        try {
            return $do();
        } finally {
            $before ? self::use($before) : self::leave();
        }
    }

    public static function migrate(Shop $shop): void
    {
        self::within($shop, fn () => Artisan::call('migrate', ['--database' => 'tenant', '--path' => 'database/migrations/tenant', '--force' => true]));
    }

    /** @param array $in shop_name, name, phone, city, username, password, demo */
    public static function create(array $in, ?int $trialDays = null): Shop
    {
        set_time_limit(300);
        $trial = $trialDays ?? Setting::get('trial_days');
        $shop = Shop::create([
            'code' => self::code($in['shop_name'], $in['name']), 'db_name' => 'new_'.Str::lower(Str::random(20)), 'name' => $in['shop_name'], 'owner_name' => $in['name'],
            'phone' => $in['phone'], 'city' => $in['city'] ?? null, 'is_trial' => $trial > 0, 'plan_name' => $trial > 0 ? 'Free trial' : null,
            'expires_on' => $trial > 0 ? today()->addDays($trial)->toDateString() : null, 'features' => Shop::FEATURES,
        ]);
        $db = config('database.tenant_prefix').$shop->id;
        try {
            DB::connection('provision')->statement("CREATE DATABASE `$db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        } catch (\Throwable $e) {
            $shop->delete();
            throw $e;
        }
        try {
            $shop->update(['db_name' => $db]);
            self::migrate($shop);
            self::within($shop, function () use ($in) {
                Demo::owner($in['username'], $in['password'], $in['name']);
                if ($in['demo'] ?? false) {
                    Demo::fill();
                }
                Settings::put(['shop_name' => $in['shop_name'], 'phone' => $in['phone']]);
            });
        } catch (\Throwable $e) {
            // Only the database made a moment ago is removed.
            DB::connection('provision')->statement("DROP DATABASE `$db`");
            $shop->delete();
            throw $e;
        }

        return $shop->fresh();
    }

    /** Typed on every login, so it must be easy. A name in Hindi would turn into odd letters; then the owner's name helps. */
    private static function code(string $name, string $owner): string
    {
        $base = Str::isAscii($name) ? Str::slug($name) : (Str::isAscii($owner) ? Str::slug($owner).'-shop' : 'shop-'.random_int(100, 999));
        $base = Str::limit($base, 24, '');
        $base = trim($base, '-') ?: 'shop';
        $code = $base;
        while (Shop::where('code', $code)->exists()) {
            $code = $base.'-'.random_int(10, 9999);
        }

        return $code;
    }
}
