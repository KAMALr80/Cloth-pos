<?php

namespace App\Models;

class Sale extends Base
{
    protected $table = 'sales';

    public function items()
    {
        return $this->hasMany(SaleItem::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class)->where('type', '!=', 'refund');
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class)->select('id', 'name');
    }

    public function salesperson()
    {
        return $this->belongsTo(User::class, 'salesperson_id')->select('id', 'name');
    }

    public function returns()
    {
        return $this->hasMany(SaleReturn::class);
    }
}
