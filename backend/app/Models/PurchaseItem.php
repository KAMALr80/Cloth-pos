<?php

namespace App\Models;

class PurchaseItem extends Base
{
    protected $table = 'purchase_items';

    public $timestamps = false;

    public function variant()
    {
        return $this->belongsTo(Variant::class);
    }
}
