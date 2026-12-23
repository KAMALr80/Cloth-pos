<?php

namespace App\Models;

class SaleItem extends Base
{
    protected $table = 'sale_items';

    public $timestamps = false;

    public function variant()
    {
        return $this->belongsTo(Variant::class);
    }
}
