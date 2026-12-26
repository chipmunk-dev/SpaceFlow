<?php

namespace App\Http\Requests;

class BookingRequest extends RangeRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge(['key' => $this->header('Idempotency-Key')]);
    }

    public function rules(): array
    {
        $rules = [
            'key' => ['required', 'uuid'],
            'user_id' => ['prohibited'],
            'role' => ['prohibited'],
            'status' => ['prohibited'],
            'version' => $this->isMethod('POST') ? ['prohibited'] : ['required', 'integer', 'min:1'],
        ];
        if (! $this->isMethod('DELETE')) {
            $rules += $this->timestamps() + [
                'floor_version' => ['sometimes', 'integer', 'min:1'],
                'resource_id' => ['required', 'integer', 'min:1'],
                'party_size' => ['required', 'integer', 'between:1,6'],
            ];
        }

        return $rules;
    }
}
