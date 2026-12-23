<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Payment;
use App\Models\Shift;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Ledger
{
    /** Change what a (locked) customer owes, with a line in the khata. */
    public static function customer(Customer $c, float $amount, string $type, ?string $ref = null, ?string $note = null): void
    {
        if ($amount == 0.0) {
            return;
        }
        $c->due = round((float) $c->due + $amount, 2);
        $c->save();
        DB::table('customer_ledger')->insert([
            'customer_id' => $c->id, 'type' => $type, 'amount' => $amount, 'balance' => $c->due,
            'ref' => $ref, 'note' => $note, 'created_at' => now(),
        ]);
    }

    public static function pay(string $type, string $method, float $amount, array $extra = []): void
    {
        $shift = Shift::openFor(auth()->id());
        if ($method === 'cash' && ! $shift) {
            throw ValidationException::withMessages(['shift' => 'Open your cash register first.']);
        }
        Payment::create(['type' => $type, 'method' => $method, 'amount' => $amount, 'shift_id' => $shift?->id, 'user_id' => auth()->id(), 'created_at' => now()] + $extra);
    }

    public static function audit(string $action, ?string $ref = null, ?string $detail = null): void
    {
        DB::table('audit_log')->insert(['user_id' => auth()->id(), 'action' => $action, 'ref' => $ref, 'detail' => $detail ? mb_substr($detail, 0, 250) : null, 'created_at' => now()]);
    }
}
