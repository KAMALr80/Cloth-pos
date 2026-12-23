<?php

use App\Http\Controllers\Api;
use App\Http\Controllers\Platform;
use Illuminate\Support\Facades\Route;

Route::get('/boot', [Api\AuthController::class, 'boot']);
Route::post('/signup', [Api\AuthController::class, 'signup']);
Route::post('/login', [Api\AuthController::class, 'login']);
Route::get('/media/{file}', [Api\ProductController::class, 'media']);

Route::get('/media/platform/{file}', [Platform\AdminController::class, 'qr']);

// Always open to a logged-in shop, also when its subscription has ended
Route::middleware(['shop', 'auth:sanctum'])->group(function () {
    Route::get('/me', [Api\AuthController::class, 'me']);
    Route::post('/logout', [Api\AuthController::class, 'logout']);
    Route::post('/password', [Api\AuthController::class, 'password']);
    Route::get('/subscription', [Api\SubscriptionController::class, 'show']);
    Route::middleware('role:owner')->group(function () {
        Route::post('/subscription/pay', [Api\SubscriptionController::class, 'pay']);
        Route::delete('/subscription/pay/{id}', [Api\SubscriptionController::class, 'cancel']);
    });
});

Route::middleware(['shop', 'auth:sanctum', 'subscribed'])->group(function () {
    Route::get('/home', Api\HomeController::class);

    // Counter: everyone
    Route::get('/catalog', [Api\ProductController::class, 'catalog']);
    Route::get('/lookups', [Api\ProductController::class, 'lookups']);
    Route::get('/coupons/check', [Api\OfferController::class, 'check'])->middleware('subscribed:coupons');
    Route::get('/credit-notes/{code}', [Api\SaleController::class, 'creditNote']);
    Route::get('/sales', [Api\SaleController::class, 'index']);
    Route::post('/sales', [Api\SaleController::class, 'store']);
    Route::get('/sales/{id}', [Api\SaleController::class, 'show'])->whereNumber('id');
    Route::post('/sales/{id}/return', [Api\SaleController::class, 'return'])->whereNumber('id');
    Route::get('/held', [Api\SaleController::class, 'held']);
    Route::post('/held', [Api\SaleController::class, 'hold']);
    Route::delete('/held/{id}', [Api\SaleController::class, 'unhold']);

    Route::get('/shift', [Api\ShiftController::class, 'current']);
    Route::post('/shift/open', [Api\ShiftController::class, 'open']);
    Route::post('/shift/close', [Api\ShiftController::class, 'close']);
    Route::post('/shift/cash', [Api\ShiftController::class, 'cash']);

    Route::get('/customers', [Api\CustomerController::class, 'index']);
    Route::post('/customers', [Api\CustomerController::class, 'store']);
    Route::get('/customers/{id}', [Api\CustomerController::class, 'show']);
    Route::put('/customers/{id}', [Api\CustomerController::class, 'update']);
    Route::post('/customers/{id}/receive', [Api\CustomerController::class, 'receive']);

    Route::get('/alterations', [Api\AlterationController::class, 'index'])->middleware('subscribed:alterations');
    Route::post('/alterations', [Api\AlterationController::class, 'store'])->middleware('subscribed:alterations');
    Route::put('/alterations/{id}', [Api\AlterationController::class, 'update'])->middleware('subscribed:alterations');

    Route::get('/products', [Api\ProductController::class, 'index']);
    Route::get('/products/{id}', [Api\ProductController::class, 'show'])->whereNumber('id');

    // Stock, buying and accounts: owner and managers
    Route::middleware('role:owner,manager')->group(function () {
        Route::post('/products', [Api\ProductController::class, 'save']);
        Route::put('/products/{id}', [Api\ProductController::class, 'save'])->whereNumber('id');
        Route::post('/products/import', [Api\ProductController::class, 'import'])->middleware('subscribed:import');
        Route::post('/products/{id}/image', [Api\ProductController::class, 'image'])->whereNumber('id');
        Route::get('/stock', [Api\StockController::class, 'index']);
        Route::get('/stock/{id}/moves', [Api\StockController::class, 'moves']);
        Route::post('/stock/{id}/adjust', [Api\StockController::class, 'adjust']);
        Route::post('/stock/count', [Api\StockController::class, 'count']);

        Route::get('/suppliers', [Api\PurchaseController::class, 'suppliers'])->middleware('subscribed:purchases');
        Route::post('/suppliers', [Api\PurchaseController::class, 'saveSupplier'])->middleware('subscribed:purchases');
        Route::put('/suppliers/{id}', [Api\PurchaseController::class, 'saveSupplier'])->middleware('subscribed:purchases');
        Route::post('/suppliers/{id}/pay', [Api\PurchaseController::class, 'paySupplier'])->middleware('subscribed:purchases');
        Route::get('/purchases', [Api\PurchaseController::class, 'index'])->middleware('subscribed:purchases');
        Route::post('/purchases', [Api\PurchaseController::class, 'store'])->middleware('subscribed:purchases');
        Route::get('/purchases/{id}', [Api\PurchaseController::class, 'show'])->middleware('subscribed:purchases');

        Route::get('/coupons', [Api\OfferController::class, 'index'])->middleware('subscribed:coupons');
        Route::post('/coupons', [Api\OfferController::class, 'save'])->middleware('subscribed:coupons');
        Route::put('/coupons/{id}', [Api\OfferController::class, 'save'])->middleware('subscribed:coupons');

        Route::get('/expenses', [Api\ShiftController::class, 'expenses'])->middleware('subscribed:expenses');
        Route::post('/expenses', [Api\ShiftController::class, 'addExpense'])->middleware('subscribed:expenses');
        Route::get('/shifts', [Api\ShiftController::class, 'index']);

        Route::get('/reports/{name}', [Api\ReportController::class, 'show'])->middleware('subscribed:reports');
    });

    Route::middleware('role:owner')->group(function () {
        Route::put('/settings', [Api\AuthController::class, 'saveSettings']);
        Route::get('/users', [Api\AuthController::class, 'users']);
        Route::post('/users', [Api\AuthController::class, 'saveUser']);
        Route::put('/users/{id}', [Api\AuthController::class, 'saveUser']);
        Route::get('/audit', [Api\AuthController::class, 'audit']);
    });
});

// The seller of the software
Route::prefix('admin')->group(function () {
    Route::post('/login', [Platform\AdminController::class, 'login']);
    Route::middleware('admin')->group(function () {
        Route::get('/me', [Platform\AdminController::class, 'me']);
        Route::post('/logout', [Platform\AdminController::class, 'logout']);
        Route::post('/password', [Platform\AdminController::class, 'password']);
        Route::get('/overview', [Platform\AdminController::class, 'overview']);
        Route::get('/payments', [Platform\PaymentController::class, 'index']);
        Route::get('/payments/{id}/screenshot', [Platform\PaymentController::class, 'screenshot']);
        Route::post('/payments/{id}/approve', [Platform\PaymentController::class, 'approve']);
        Route::post('/payments/{id}/reject', [Platform\PaymentController::class, 'reject']);
        Route::get('/shops', [Platform\ShopController::class, 'index']);
        Route::post('/shops', [Platform\ShopController::class, 'store']);
        Route::get('/shops/{id}', [Platform\ShopController::class, 'show']);
        Route::put('/shops/{id}', [Platform\ShopController::class, 'update']);
        Route::post('/shops/{id}/grant', [Platform\ShopController::class, 'grant']);
        Route::post('/shops/{id}/password', [Platform\ShopController::class, 'password']);
        Route::get('/plans', [Platform\PlanController::class, 'index']);
        Route::post('/plans', [Platform\PlanController::class, 'save']);
        Route::put('/plans/{id}', [Platform\PlanController::class, 'save']);
        Route::put('/settings', [Platform\AdminController::class, 'settings']);
        Route::post('/settings/qr', [Platform\AdminController::class, 'uploadQr']);
        Route::delete('/settings/qr', [Platform\AdminController::class, 'removeQr']);
    });
});
