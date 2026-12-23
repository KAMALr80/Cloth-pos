<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('settings', function (Blueprint $t) {
            $t->string('key', 60)->primary();
            $t->text('value')->nullable();
        });

        // One row per running number (invoice, return, purchase, barcode...), locked while a number is taken.
        Schema::create('counters', function (Blueprint $t) {
            $t->string('name', 40)->primary();
            $t->unsignedBigInteger('value')->default(0);
        });

        Schema::create('categories', function (Blueprint $t) {
            $t->id();
            $t->string('name', 80)->unique();
            $t->unsignedInteger('sort')->default(0);
            $t->timestamps();
        });

        Schema::create('brands', function (Blueprint $t) {
            $t->id();
            $t->string('name', 80)->unique();
            $t->timestamps();
        });

        Schema::create('suppliers', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120);
            $t->string('phone', 20)->nullable();
            $t->string('gstin', 15)->nullable();
            $t->string('address')->nullable();
            $t->decimal('balance', 12, 2)->default(0); // what the shop owes
            $t->timestamps();
        });

        Schema::create('products', function (Blueprint $t) {
            $t->id();
            $t->string('name', 160)->index();
            $t->string('style_code', 40)->unique();
            $t->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('brand_id')->nullable()->constrained()->nullOnDelete();
            $t->enum('gender', ['men', 'women', 'boys', 'girls', 'unisex'])->default('unisex');
            $t->string('fabric', 60)->nullable();
            $t->string('fit', 40)->nullable();
            $t->string('season', 40)->nullable();
            $t->enum('weave', ['plain', 'twill', 'check', 'stripe', 'print', 'zari'])->default('plain');
            $t->enum('unit', ['pcs', 'mtr'])->default('pcs');
            $t->string('hsn', 8)->nullable();
            $t->enum('tax_mode', ['apparel', 'fixed'])->default('apparel'); // apparel = GST slab chosen by price per piece
            $t->decimal('tax_rate', 5, 2)->default(5);
            $t->string('image')->nullable();
            $t->text('description')->nullable();
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });

        Schema::create('variants', function (Blueprint $t) {
            $t->id();
            $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->string('size', 20)->default('Free');
            $t->string('color', 40)->default('');
            $t->string('color_hex', 7)->default('#8A94A6');
            $t->string('sku', 60)->unique();
            $t->string('barcode', 40)->unique();
            $t->decimal('mrp', 12, 2);
            $t->decimal('price', 12, 2); // GST-inclusive selling price
            $t->decimal('cost', 12, 2)->default(0); // moving average, without GST
            $t->decimal('stock', 12, 2)->default(0);
            $t->decimal('reorder_level', 12, 2)->default(2);
            $t->boolean('is_active')->default(true);
            $t->timestamps();
            $t->unique(['product_id', 'size', 'color']);
        });

        Schema::create('stock_moves', function (Blueprint $t) {
            $t->id();
            $t->foreignId('variant_id')->constrained()->cascadeOnDelete();
            $t->enum('type', ['opening', 'purchase', 'sale', 'return', 'adjust', 'count', 'damage', 'supplier_return']);
            $t->decimal('qty', 12, 2);
            $t->decimal('balance', 12, 2);
            $t->string('ref', 40)->nullable();
            $t->string('note')->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('customers', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120)->index();
            $t->string('phone', 15)->unique();
            $t->string('email', 120)->nullable();
            $t->string('address')->nullable();
            $t->string('gstin', 15)->nullable();
            $t->date('birthday')->nullable();
            $t->unsignedInteger('points')->default(0);
            $t->decimal('due', 12, 2)->default(0); // udhaar
            $t->decimal('credit_limit', 12, 2)->default(0);
            $t->json('measurements')->nullable();
            $t->string('notes')->nullable();
            $t->timestamps();
        });

        Schema::create('customer_ledger', function (Blueprint $t) {
            $t->id();
            $t->foreignId('customer_id')->constrained()->cascadeOnDelete();
            $t->string('type', 20); // sale | receipt | return | opening
            $t->decimal('amount', 12, 2); // + adds to what the customer owes
            $t->decimal('balance', 12, 2);
            $t->string('ref', 40)->nullable();
            $t->string('note')->nullable();
            $t->timestamp('created_at')->useCurrent();
        });

        Schema::create('shifts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->timestamp('opened_at')->useCurrent();
            $t->decimal('opening_cash', 12, 2)->default(0);
            $t->timestamp('closed_at')->nullable();
            $t->decimal('expected_cash', 12, 2)->nullable();
            $t->decimal('counted_cash', 12, 2)->nullable();
            $t->string('note')->nullable();
        });

        Schema::create('coupons', function (Blueprint $t) {
            $t->id();
            $t->string('code', 30)->unique();
            $t->enum('type', ['pct', 'amt']);
            $t->decimal('value', 12, 2);
            $t->decimal('min_bill', 12, 2)->default(0);
            $t->decimal('max_discount', 12, 2)->nullable();
            $t->date('starts_on')->nullable();
            $t->date('ends_on')->nullable();
            $t->unsignedInteger('usage_limit')->nullable();
            $t->unsignedInteger('used')->default(0);
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });

        Schema::create('sales', function (Blueprint $t) {
            $t->id();
            $t->uuid('client_uuid')->unique(); // a double tap or a retry never makes a second bill
            $t->string('invoice_no', 20)->unique();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('salesperson_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $t->decimal('gross', 12, 2);
            $t->decimal('line_discount', 12, 2)->default(0);
            $t->decimal('bill_discount', 12, 2)->default(0);
            $t->string('coupon_code', 30)->nullable();
            $t->decimal('coupon_discount', 12, 2)->default(0);
            $t->unsignedInteger('points_redeemed')->default(0);
            $t->decimal('points_discount', 12, 2)->default(0);
            $t->unsignedInteger('points_earned')->default(0);
            $t->decimal('taxable', 12, 2);
            $t->decimal('cgst', 12, 2)->default(0);
            $t->decimal('sgst', 12, 2)->default(0);
            $t->decimal('round_off', 6, 2)->default(0);
            $t->decimal('total', 12, 2);
            $t->decimal('paid', 12, 2)->default(0);
            $t->decimal('due', 12, 2)->default(0);
            $t->decimal('tendered', 12, 2)->default(0);
            $t->decimal('change_given', 12, 2)->default(0);
            $t->decimal('refunded', 12, 2)->default(0);
            $t->string('note')->nullable();
            $t->timestamp('created_at')->useCurrent()->index();
            $t->timestamp('updated_at')->nullable();
        });

        Schema::create('sale_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $t->foreignId('variant_id')->nullable()->constrained()->nullOnDelete();
            $t->string('name', 160); // copied, so old bills never change
            $t->string('size', 20)->default('');
            $t->string('color', 40)->default('');
            $t->string('sku', 60);
            $t->string('hsn', 8)->nullable();
            $t->string('unit', 5)->default('pcs');
            $t->decimal('qty', 12, 2);
            $t->decimal('mrp', 12, 2);
            $t->decimal('price', 12, 2);
            $t->decimal('discount', 12, 2)->default(0); // line discount
            $t->decimal('bill_share', 12, 2)->default(0); // its share of bill discount, coupon and points
            $t->decimal('tax_rate', 5, 2);
            $t->decimal('taxable', 12, 2);
            $t->decimal('tax', 12, 2);
            $t->decimal('total', 12, 2);
            $t->decimal('cost', 12, 2)->default(0);
            $t->decimal('returned_qty', 12, 2)->default(0);
            $t->decimal('returned_amount', 12, 2)->default(0);
        });

        Schema::create('returns', function (Blueprint $t) {
            $t->id();
            $t->string('return_no', 20)->unique();
            $t->foreignId('sale_id')->constrained();
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('user_id')->constrained();
            $t->decimal('total', 12, 2);
            $t->decimal('due_adjusted', 12, 2)->default(0);
            $t->decimal('refund', 12, 2)->default(0);
            $t->string('method', 20)->nullable();
            $t->string('credit_note_code', 20)->nullable();
            $t->string('reason', 60)->nullable();
            $t->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('return_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('return_id')->constrained()->cascadeOnDelete();
            $t->foreignId('sale_item_id')->constrained();
            $t->decimal('qty', 12, 2);
            $t->decimal('taxable', 12, 2);
            $t->decimal('tax', 12, 2);
            $t->decimal('amount', 12, 2);
            $t->boolean('restocked')->default(true);
        });

        Schema::create('credit_notes', function (Blueprint $t) {
            $t->id();
            $t->string('code', 20)->unique();
            $t->foreignId('return_id')->constrained()->cascadeOnDelete();
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->decimal('amount', 12, 2);
            $t->decimal('balance', 12, 2);
            $t->timestamps();
        });

        // Every rupee in (+) or out (-). A register's cash is the sum of its cash rows.
        Schema::create('payments', function (Blueprint $t) {
            $t->id();
            $t->enum('type', ['sale', 'refund', 'due_receipt', 'supplier', 'expense', 'cash_in', 'cash_out', 'alteration']);
            $t->enum('method', ['cash', 'upi', 'card', 'credit_note', 'bank']);
            $t->decimal('amount', 12, 2);
            $t->string('reference', 80)->nullable();
            $t->foreignId('sale_id')->nullable()->constrained()->cascadeOnDelete();
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('user_id')->constrained();
            $t->string('note')->nullable();
            $t->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('held_bills', function (Blueprint $t) {
            $t->id();
            $t->string('label', 80);
            $t->json('payload');
            $t->decimal('total', 12, 2)->default(0);
            $t->foreignId('user_id')->constrained();
            $t->timestamps();
        });

        Schema::create('purchases', function (Blueprint $t) {
            $t->id();
            $t->string('purchase_no', 20)->unique();
            $t->foreignId('supplier_id')->constrained();
            $t->string('bill_no', 40)->nullable();
            $t->date('bill_date');
            $t->decimal('subtotal', 12, 2);
            $t->decimal('tax', 12, 2)->default(0);
            $t->decimal('total', 12, 2);
            $t->decimal('paid', 12, 2)->default(0);
            $t->foreignId('user_id')->constrained();
            $t->string('note')->nullable();
            $t->timestamps();
        });

        Schema::create('purchase_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('purchase_id')->constrained()->cascadeOnDelete();
            $t->foreignId('variant_id')->constrained();
            $t->decimal('qty', 12, 2);
            $t->decimal('cost', 12, 2);
            $t->decimal('tax_rate', 5, 2)->default(5);
            $t->decimal('total', 12, 2);
        });

        Schema::create('expenses', function (Blueprint $t) {
            $t->id();
            $t->string('category', 40);
            $t->decimal('amount', 12, 2);
            $t->string('method', 20)->default('cash');
            $t->string('note')->nullable();
            $t->date('spent_on')->index();
            $t->foreignId('user_id')->constrained();
            $t->timestamps();
        });

        Schema::create('alterations', function (Blueprint $t) {
            $t->id();
            $t->string('ticket_no', 20)->unique();
            $t->foreignId('customer_id')->constrained();
            $t->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
            $t->string('garment', 120);
            $t->text('work');
            $t->json('measurements')->nullable();
            $t->string('tailor', 80)->nullable();
            $t->decimal('charge', 12, 2)->default(0);
            $t->decimal('paid', 12, 2)->default(0);
            $t->date('due_on')->index();
            $t->enum('status', ['pending', 'stitching', 'ready', 'delivered'])->default('pending');
            $t->foreignId('user_id')->constrained();
            $t->timestamps();
        });

        Schema::create('audit_log', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('action', 40);
            $t->string('ref', 60)->nullable();
            $t->string('detail')->nullable();
            $t->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        foreach (['audit_log', 'alterations', 'expenses', 'purchase_items', 'purchases', 'held_bills', 'payments', 'credit_notes', 'return_items', 'returns', 'sale_items', 'sales', 'coupons', 'shifts', 'customer_ledger', 'customers', 'stock_moves', 'variants', 'products', 'suppliers', 'brands', 'categories', 'counters', 'settings'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
