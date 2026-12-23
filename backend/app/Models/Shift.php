<?php

namespace App\Models;

class Shift extends Base
{
    protected $table = 'shifts';

    public $timestamps = false;

    public static function openFor(int $userId): ?self
    {
        return self::where('user_id', $userId)->whereNull('closed_at')->latest('id')->first();
    }

    public function expectedCash(): float
    {
        return round((float) $this->opening_cash
            + (float) Payment::where('shift_id', $this->id)->where('method', 'cash')->sum('amount'), 2);
    }
}
