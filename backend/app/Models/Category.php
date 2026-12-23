<?php

namespace App\Models;

class Category extends Base
{
    protected $table = 'categories';

    public function products()
    {
        return $this->hasMany(Product::class);
    }
}
