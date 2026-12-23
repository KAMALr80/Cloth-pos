<?php

namespace App\Models;

class Product extends Base
{
    protected $table = 'products';

    protected $casts = ['is_active' => 'bool'];

    public function variants()
    {
        return $this->hasMany(Variant::class)->orderBy('id');
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function brand()
    {
        return $this->belongsTo(Brand::class);
    }
}
