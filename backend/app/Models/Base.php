<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Dates go out in shop time (Y-m-d H:i:s), the same form raw queries give. */
abstract class Base extends Model
{
    protected $guarded = [];

    protected function serializeDate(\DateTimeInterface $date): string
    {
        return $date->format('Y-m-d H:i:s');
    }
}
