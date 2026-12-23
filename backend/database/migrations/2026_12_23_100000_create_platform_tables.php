<?php

use App\Models\Platform\Shop;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** The main database: who sells the software, which shops use it, and what they paid. Shop data is never here. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admins', function (Blueprint $t) {
            $t->id();
            $t->string('name', 80);
            $t->string('username', 40)->unique();
            $t->string('password');
            $t->timestamps();
        });

        Schema::create('admin_sessions', function (Blueprint $t) {
            $t->char('token_hash', 64)->primary();
            $t->foreignId('admin_id')->constrained()->cascadeOnDelete();
            $t->timestamp('expires_at');
        });

        Schema::create('platform_settings', function (Blueprint $t) {
            $t->string('key', 60)->primary();
            $t->text('value')->nullable();
        });

        Schema::create('plans', function (Blueprint $t) {
            $t->id();
            $t->string('name', 60);
            $t->string('tagline', 120)->nullable();
            $t->decimal('price', 12, 2);
            $t->unsignedInteger('days');
            $t->json('features');
            $t->unsignedInteger('max_staff')->nullable(); // empty = no limit
            $t->unsignedInteger('max_products')->nullable();
            $t->unsignedInteger('sort')->default(0);
            $t->boolean('is_popular')->default(false);
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });

        Schema::create('shops', function (Blueprint $t) {
            $t->id();
            $t->string('code', 40)->unique(); // typed at login
            $t->string('db_name', 64)->unique();
            $t->string('name', 80);
            $t->string('owner_name', 80);
            $t->string('phone', 15)->unique();
            $t->string('city', 60)->nullable();
            // What this shop may use. Copied from the plan, then the admin can change it for one shop.
            $t->foreignId('plan_id')->nullable()->constrained()->nullOnDelete();
            $t->string('plan_name', 60)->nullable();
            $t->boolean('is_trial')->default(false);
            $t->date('expires_on')->nullable(); // last day it works; empty = never activated
            $t->json('features');
            $t->unsignedInteger('max_staff')->nullable();
            $t->unsignedInteger('max_products')->nullable();
            $t->boolean('is_blocked')->default(false);
            $t->string('block_reason', 200)->nullable();
            $t->text('admin_note')->nullable();
            $t->timestamp('last_seen_at')->nullable();
            $t->timestamps();
        });

        Schema::create('subscription_payments', function (Blueprint $t) {
            $t->id();
            $t->string('ref', 20)->unique(); // shown to both sides, also sent as the UPI note
            $t->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $t->foreignId('plan_id')->nullable()->constrained()->nullOnDelete();
            $t->string('plan_name', 60);
            $t->decimal('amount', 12, 2);
            $t->string('utr', 40)->nullable()->index(); // bank reference typed by the shop
            $t->string('screenshot')->nullable();
            $t->string('method', 20)->default('upi');
            $t->enum('status', ['pending', 'approved', 'rejected'])->default('pending')->index();
            $t->unsignedInteger('days')->nullable();
            $t->date('valid_until')->nullable();
            $t->string('reason', 200)->nullable();
            $t->foreignId('admin_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamp('decided_at')->nullable();
            $t->timestamps();
        });

        Schema::create('platform_log', function (Blueprint $t) {
            $t->id();
            $t->foreignId('admin_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('shop_id')->nullable()->constrained()->nullOnDelete();
            $t->string('action', 60);
            $t->string('detail')->nullable();
            $t->timestamp('created_at')->useCurrent()->index();
        });

        $all = json_encode(Shop::FEATURES);
        $now = now();
        // A starting point only. The admin sets the real names and prices.
        DB::table('plans')->insert([
            ['name' => 'Basic', 'tagline' => 'Billing and stock for one small shop', 'price' => 499, 'days' => 30, 'features' => json_encode(['expenses']), 'max_staff' => 2, 'max_products' => 500, 'sort' => 1, 'is_popular' => false, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Pro', 'tagline' => 'Everything, for a busy shop', 'price' => 999, 'days' => 30, 'features' => $all, 'max_staff' => 10, 'max_products' => null, 'sort' => 2, 'is_popular' => true, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Pro yearly', 'tagline' => 'Everything for a full year', 'price' => 9999, 'days' => 365, 'features' => $all, 'max_staff' => null, 'max_products' => null, 'sort' => 3, 'is_popular' => false, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        foreach (['platform_log', 'subscription_payments', 'shops', 'plans', 'platform_settings', 'admin_sessions', 'admins'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
