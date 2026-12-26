<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'resource_id' => $this->resource_id,
            'code' => $this->space->code,
            'zone' => $this->space->zone,
            'starts_at' => $this->starts_at->toIso8601ZuluString(),
            'ends_at' => $this->ends_at->toIso8601ZuluString(),
            'party_size' => $this->party_size,
            'version' => $this->version,
            'cancelled_at' => $this->cancelled_at?->toIso8601ZuluString(),
            'status' => $this->resource->status(),
        ];
    }
}
