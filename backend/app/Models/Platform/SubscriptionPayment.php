<?php

namespace App\Models\Platform;

use App\Models\Base;

class SubscriptionPayment extends Base
{
    protected $connection = 'mysql';

    public function shop()
    {
        return $this->belongsTo(Shop::class);
    }

    public function plan()
    {
        return $this->belongsTo(Plan::class);
    }
}
