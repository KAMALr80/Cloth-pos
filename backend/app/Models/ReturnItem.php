<?php

namespace App\Models;

class ReturnItem extends Base
{
    protected $table = 'return_items';

    public $timestamps = false;

    protected $casts = ['restocked' => 'bool'];
}
