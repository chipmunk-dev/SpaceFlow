<?php

namespace App\Http\Requests;

class BlockRequest extends RangeRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge(['key' => $this->header('Idempotency-Key')]);
    }

    public function rules(): array
    {
        $rules = ['key' => ['required', 'uuid']];
        if ($this->isMethod('POST')) {
            $rules += $this->timestamps() + [
                'floor_version' => ['sometimes', 'integer', 'min:1'],
                'resource_id' => ['required', 'integer', 'min:1'],
                'reason' => ['required', 'string', 'max:100'],
            ];
        }

        return $rules;
    }
}
