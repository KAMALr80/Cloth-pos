<?php

namespace App\Models;

class HeldBill extends Base
{
    protected $table = 'held_bills';

    protected $casts = ['payload' => 'array'];
}
