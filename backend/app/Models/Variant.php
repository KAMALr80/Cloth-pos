<?php

namespace App\Models;

class Variant extends Base
{
    protected $table = 'variants';

    protected $casts = ['is_active' => 'bool'];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
