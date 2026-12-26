<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Space extends Model
{
    use HasFactory;

    protected $table = 'resources';

    protected $hidden = ['created_at', 'updated_at'];

    protected function casts(): array
    {
        return ['features' => 'array', 'active' => 'boolean'];
    }
}
