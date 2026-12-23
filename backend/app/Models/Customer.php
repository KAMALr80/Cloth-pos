<?php

namespace App\Models;

class Customer extends Base
{
    protected $table = 'customers';

    protected $casts = ['measurements' => 'array'];
}
