<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return ['starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime', 'cancelled_at' => 'immutable_datetime'];
    }

    public function space(): BelongsTo
    {
        return $this->belongsTo(Space::class, 'resource_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function status(): string
    {
        if ($this->cancelled_at) {
            return 'cancelled';
        }

        return match (true) {
            $this->ends_at->isPast() || $this->ends_at->equalTo(now()) => 'completed',
            $this->starts_at->isFuture() => 'upcoming',
            default => 'active',
        };
    }
}
