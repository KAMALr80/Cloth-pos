<?php

namespace App\Models;

class Coupon extends Base
{
    protected $table = 'coupons';

    protected $casts = ['is_active' => 'bool'];
}
