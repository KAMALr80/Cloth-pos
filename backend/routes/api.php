<?php

use App\Http\Controllers\Api;
use Illuminate\Support\Facades\Route;

Route::get('/boot', [Api\AuthController::class, 'boot']);
Route::post('/setup', [Api\AuthController::class, 'setup']);
Route::post('/login', [Api\AuthController::class, 'login']);
Route::get('/media/{file}', [Api\ProductController::class, 'media']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [Api\AuthController::class, 'me']);
    Route::post('/logout', [Api\AuthController::class, 'logout']);
    Route::post('/password', [Api\AuthController::class, 'password']);
    Route::get('/home', Api\HomeController::class);

    // Counter: everyone
    Route::get('/catalog', [Api\ProductController::class, 'catalog']);
    Route::get('/lookups', [Api\ProductController::class, 'lookups']);
    Route::get('/coupons/check', [Api\OfferController::class, 'check']);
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

    Route::get('/alterations', [Api\AlterationController::class, 'index']);
    Route::post('/alterations', [Api\AlterationController::class, 'store']);
    Route::put('/alterations/{id}', [Api\AlterationController::class, 'update']);

    Route::get('/products', [Api\ProductController::class, 'index']);
    Route::get('/products/{id}', [Api\ProductController::class, 'show'])->whereNumber('id');

    // Stock, buying and accounts: owner and managers
    Route::middleware('role:owner,manager')->group(function () {
        Route::post('/products', [Api\ProductController::class, 'save']);
        Route::put('/products/{id}', [Api\ProductController::class, 'save'])->whereNumber('id');
        Route::post('/products/import', [Api\ProductController::class, 'import']);
        Route::post('/products/{id}/image', [Api\ProductController::class, 'image'])->whereNumber('id');
        Route::get('/stock', [Api\StockController::class, 'index']);
        Route::get('/stock/{id}/moves', [Api\StockController::class, 'moves']);
        Route::post('/stock/{id}/adjust', [Api\StockController::class, 'adjust']);
        Route::post('/stock/count', [Api\StockController::class, 'count']);

        Route::get('/suppliers', [Api\PurchaseController::class, 'suppliers']);
        Route::post('/suppliers', [Api\PurchaseController::class, 'saveSupplier']);
        Route::put('/suppliers/{id}', [Api\PurchaseController::class, 'saveSupplier']);
        Route::post('/suppliers/{id}/pay', [Api\PurchaseController::class, 'paySupplier']);
        Route::get('/purchases', [Api\PurchaseController::class, 'index']);
        Route::post('/purchases', [Api\PurchaseController::class, 'store']);
        Route::get('/purchases/{id}', [Api\PurchaseController::class, 'show']);

        Route::get('/coupons', [Api\OfferController::class, 'index']);
        Route::post('/coupons', [Api\OfferController::class, 'save']);
        Route::put('/coupons/{id}', [Api\OfferController::class, 'save']);

        Route::get('/expenses', [Api\ShiftController::class, 'expenses']);
        Route::post('/expenses', [Api\ShiftController::class, 'addExpense']);
        Route::get('/shifts', [Api\ShiftController::class, 'index']);

        Route::get('/reports/{name}', [Api\ReportController::class, 'show']);
    });

    Route::middleware('role:owner')->group(function () {
        Route::put('/settings', [Api\AuthController::class, 'saveSettings']);
        Route::get('/users', [Api\AuthController::class, 'users']);
        Route::post('/users', [Api\AuthController::class, 'saveUser']);
        Route::put('/users/{id}', [Api\AuthController::class, 'saveUser']);
        Route::get('/audit', [Api\AuthController::class, 'audit']);
    });
});
