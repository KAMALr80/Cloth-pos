<?php

namespace App\Models\Platform;

use App\Models\Base;

class Admin extends Base
{
    protected $connection = 'mysql';

    protected $hidden = ['password'];

    protected $casts = ['password' => 'hashed'];
}
