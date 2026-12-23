<?php

use App\Http\Middleware\AdminOnly;
use App\Http\Middleware\CastNumbers;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\InShop;
use App\Http\Middleware\Subscribed;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias(['role' => EnsureRole::class, 'shop' => InShop::class, 'subscribed' => Subscribed::class, 'admin' => AdminOnly::class]);
        // The shop's database must be open before the login is checked in it.
        $middleware->prependToPriorityList(AuthenticatesRequests::class, InShop::class);
        $middleware->appendToGroup('api', CastNumbers::class);
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
