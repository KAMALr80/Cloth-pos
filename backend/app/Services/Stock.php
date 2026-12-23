<?php

namespace App\Services;

use App\Models\Variant;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Stock
{
    /** Always the same lock order, so two counters can never deadlock on the same pieces. */
    public static function lock(array $ids)
    {
        return Variant::with('product')->whereIn('id', array_unique($ids))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
    }

    public static function move(Variant $v, float $qty, string $type, ?string $ref = null, ?string $note = null, ?int $userId = null, ?bool $allowNegative = null): void
    {
        if ($qty == 0.0) {
            return;
        }
        $new = round((float) $v->stock + $qty, 2);
        if ($qty < 0 && $new < 0 && ! ($allowNegative ?? Settings::get('allow_negative_stock'))) {
            $have = rtrim(rtrim(number_format((float) $v->stock, 2, '.', ''), '0'), '.');
            throw ValidationException::withMessages(['stock' => "Only $have left of {$v->product->name} ({$v->size} {$v->color})."]);
        }
        $v->stock = $new;
        $v->save();
        DB::table('stock_moves')->insert([
            'variant_id' => $v->id, 'type' => $type, 'qty' => $qty, 'balance' => $new,
            'ref' => $ref, 'note' => $note, 'user_id' => $userId ?? auth()->id(), 'created_at' => now(),
        ]);
    }
}
