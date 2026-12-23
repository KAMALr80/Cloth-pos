<?php

namespace App\Models;

class Alteration extends Base
{
    protected $table = 'alterations';

    protected $casts = ['measurements' => 'array'];

    public function customer()
    {
        return $this->belongsTo(Customer::class)->select('id', 'name', 'phone');
    }
}
