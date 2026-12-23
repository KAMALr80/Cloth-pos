<?php

namespace App\Models;

class Purchase extends Base
{
    protected $table = 'purchases';

    public function items()
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }
}
