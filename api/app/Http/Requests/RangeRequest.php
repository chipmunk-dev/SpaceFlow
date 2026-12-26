<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RangeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return $this->timestamps() + [
            'floor_id' => ['required', 'integer', 'in:1'],
            'editing_id' => ['sometimes', 'integer', 'min:1'],
            'zone' => ['sometimes', Rule::in(['A', 'B', 'C', 'M'])],
            'party_size' => ['sometimes', 'integer', 'between:1,6'],
            'features' => ['sometimes', 'array', 'max:5'],
            'features.*' => [Rule::in(['power', 'window', 'monitor', 'quiet', 'display'])],
        ];
    }

    protected function timestamps(): array
    {
        $instant = ['bail', 'required', 'string',
            'regex:/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/D',
            'date'];

        return ['starts_at' => $instant, 'ends_at' => $instant];
    }

    public function messages(): array
    {
        return [
            'starts_at.*' => '시작 시각에 날짜, 시각과 시간대를 포함해 주세요.',
            'ends_at.*' => '종료 시각에 날짜, 시각과 시간대를 포함해 주세요.',
            'floor_id.*' => '운영 중인 층을 선택해 주세요.',
            'party_size.*' => '이용 인원은 1명에서 6명 사이로 선택해 주세요.',
            'resource_id.*' => '공간을 선택해 주세요.',
            'version.*' => '최신 예약 내역에서 다시 진행해 주세요.',
            'key.*' => '예약 요청 번호가 유효하지 않습니다. 다시 시도해 주세요.',
        ];
    }
}
