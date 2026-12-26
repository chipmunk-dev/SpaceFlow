<?php

namespace App\Policies;

use App\Models\Booking;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class BookingPolicy
{
    public function create(User $user): bool
    {
        return $user->role === 'member';
    }

    public function update(User $user, Booking $booking): Response
    {
        return $this->create($user) && $booking->user_id === $user->id
            ? Response::allow() : Response::denyAsNotFound();
    }

    public function delete(User $user, Booking $booking): Response
    {
        return $this->update($user, $booking);
    }
}
