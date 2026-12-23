<?php

use App\Models\Platform\Admin;
use App\Models\Platform\Shop;
use App\Models\User;
use App\Services\Tenancy;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

Artisan::command('pos:wait-db {--timeout=90}', function () {
    $until = time() + (int) $this->option('timeout');
    while (true) {
        try {
            DB::connection()->getPdo();
            $this->info('Database is reachable.');

            return 0;
        } catch (Throwable $e) {
            if (time() > $until) {
                $this->error('Database not reachable: '.$e->getMessage());

                return 1;
            }
            $this->line('Waiting for database...');
            sleep(2);
        }
    }
})->purpose('Wait until the database accepts connections');

/** The main database first, then every shop. Safe to run after each update. */
Artisan::command('pos:migrate', function () {
    if ($this->call('migrate', ['--force' => true]) !== 0) {
        return 1;
    }
    $bad = 0;
    foreach (Shop::orderBy('id')->cursor() as $shop) {
        try {
            Tenancy::migrate($shop);
            $this->line("  {$shop->code} is up to date");
        } catch (Throwable $e) {
            $bad++;
            $this->error("  {$shop->code}: ".$e->getMessage());
        }
    }

    return $bad ? 1 : 0;
})->purpose('Create or upgrade the main database and the database of every shop');

/** With no answers given, ADMIN_USERNAME and ADMIN_PASSWORD are used once, for servers without a keyboard. */
Artisan::command('pos:admin {username?}', function (?string $username = null) {
    $auto = ! $username && env('ADMIN_USERNAME') && env('ADMIN_PASSWORD');
    if ($auto && Admin::exists()) {
        return 0;
    }
    $username ??= $auto ? env('ADMIN_USERNAME') : $this->ask('Admin username', 'admin');
    $password = $auto ? env('ADMIN_PASSWORD') : (string) $this->secret('Admin password (at least 8 characters)');
    if (strlen($password) < 8) {
        $this->error('Too short.');

        return 1;
    }
    $admin = Admin::updateOrCreate(['username' => $username], ['name' => ucfirst($username), 'password' => $password]);
    DB::table('admin_sessions')->where('admin_id', $admin->id)->delete();
    $this->info("Admin '$username' is ready. Open /admin in the browser.");

    return 0;
})->purpose('Make the software admin, or give them a new password');

Artisan::command('pos:has-admin', fn () => $this->line(Admin::exists() ? 'yes' : 'no'))->purpose('Used by the installer');

Artisan::command('pos:demo {--password=}', function () {
    $password = $this->option('password') ?: Str::password(10, symbols: false);
    $shop = Tenancy::create(['shop_name' => 'Thaan Cloth House', 'name' => 'Owner', 'phone' => '9'.random_int(100000000, 999999999), 'username' => 'owner', 'password' => $password, 'demo' => true], 30);
    $this->info("Demo shop is ready. Shop code: {$shop->code}, username: owner, password: $password");

    return 0;
})->purpose('Add a demo clothing shop with two months of made-up trade');

/** From the first, one-shop version: give the old database a place in the new one. */
Artisan::command('pos:adopt {database} {phone}', function (string $database, string $phone) {
    $name = DB::connection('provision')->selectOne("SELECT value FROM `$database`.settings WHERE `key` = 'shop_name'")?->value;
    $owner = DB::connection('provision')->selectOne("SELECT name FROM `$database`.users WHERE role = 'owner' ORDER BY id LIMIT 1")->name;
    $name = $name ? json_decode($name, true) : 'My shop';
    $shop = Shop::create(['code' => Str::slug($name) ?: 'shop', 'db_name' => $database, 'name' => $name, 'owner_name' => $owner, 'phone' => $phone, 'plan_name' => 'Own shop', 'expires_on' => today()->addYears(10)->toDateString(), 'features' => Shop::FEATURES]);
    Tenancy::migrate($shop);
    $this->info("Done. Shop code: {$shop->code}. Usernames and passwords stay the same.");

    return 0;
})->purpose('Take over the database of the one-shop version');

Artisan::command('pos:password {shop} {username}', function (string $shop, string $username) {
    $shop = Shop::where('code', $shop)->first();
    if (! $shop) {
        $this->error('No shop has this code.');

        return 1;
    }
    $password = (string) $this->secret('New password (min 6)');
    if (strlen($password) < 6) {
        $this->error('Too short.');

        return 1;
    }

    return Tenancy::within($shop, function () use ($username, $password) {
        $user = User::where('username', $username)->first();
        if (! $user) {
            $this->error('No such user.');

            return 1;
        }
        $user->update(['password' => $password, 'is_active' => true]);
        $user->tokens()->delete();
        $this->info('Password changed.');

        return 0;
    });
})->purpose('Reset a forgotten shop password from the server computer');
