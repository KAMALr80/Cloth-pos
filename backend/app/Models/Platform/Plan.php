<?php

namespace App\Models\Platform;

use App\Models\Base;

class Plan extends Base
{
    protected $connection = 'mysql';

    protected $casts = ['features' => 'array', 'is_active' => 'bool', 'is_popular' => 'bool'];
}
