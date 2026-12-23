<?php

use App\Models\User;
use App\Services\Demo;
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

Artisan::command('pos:demo', function () {
    if (User::query()->exists()) {
        $this->error('This database already has data. Demo data is only added to an empty one.');

        return 1;
    }
    $this->call('migrate', ['--force' => true]);
    $password = Str::password(10, symbols: false);
    Demo::owner('owner', $password);
    Demo::fill();
    $this->info("Demo shop is ready. Login: owner / $password");

    return 0;
})->purpose('Fill an empty database with a demo clothing shop');

Artisan::command('pos:password {username}', function (string $username) {
    $user = User::where('username', $username)->first();
    if (! $user) {
        $this->error('No such user.');

        return 1;
    }
    $password = (string) $this->secret('New password (min 6)');
    if (strlen($password) < 6) {
        $this->error('Too short.');

        return 1;
    }
    $user->update(['password' => $password, 'is_active' => true]);
    $user->tokens()->delete();
    $this->info('Password changed.');

    return 0;
})->purpose('Reset a forgotten password from the server computer');
