<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class FloorSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isOperator() === true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['key' => $this->isMethod('PATCH') ? $this->header('Idempotency-Key') : null]);
    }

    public function rules(): array
    {
        $time = ['required', 'string', 'regex:/^(?:[01]\d|2[0-3]):(?:00|30)(?::00)?$/D'];

        return [
            'version' => ['required', 'integer', 'min:1'],
            'key' => $this->isMethod('PATCH') ? ['required', 'uuid'] : ['nullable'],
            'effective_on' => ['nullable', 'required_with:opening_hours', 'date_format:Y-m-d'],
            'resources' => ['required_without:opening_hours', 'array', 'list', 'max:24'],
            'resources.*' => ['array:id,code,capacity,features,x_mm,z_mm,rotation,active'],
            'resources.*.id' => ['required', 'integer', 'distinct', 'min:1'],
            'resources.*.code' => ['sometimes', 'required', 'string', 'regex:/^[A-Z][A-Z0-9-]{0,7}$/D'],
            'resources.*.capacity' => ['sometimes', 'required', 'integer', 'between:1,6'],
            'resources.*.x_mm' => ['sometimes', 'required', 'integer', 'between:0,18000'],
            'resources.*.z_mm' => ['sometimes', 'required', 'integer', 'between:0,12000'],
            'resources.*.rotation' => ['sometimes', 'required', 'integer', Rule::in([0, 90, 180, 270])],
            'resources.*.active' => ['sometimes', 'boolean'],
            'resources.*.features' => ['sometimes', 'array', 'list', 'max:5'],
            'resources.*.features.*' => ['string', Rule::in(['power', 'window', 'monitor', 'quiet', 'display'])],
            'opening_hours' => ['required_without:resources', 'array', 'list', 'max:7'],
            'opening_hours.*' => ['array:weekday,opens,closes,closed'],
            'opening_hours.*.weekday' => ['required', 'integer', 'distinct', 'between:1,7'],
            'opening_hours.*.opens' => $time,
            'opening_hours.*.closes' => $time,
            'opening_hours.*.closed' => ['required', 'boolean'],
            'floor_id' => ['prohibited'], 'actor_id' => ['prohibited'], 'role' => ['prohibited'],
        ];
    }

    public function messages(): array
    {
        return [
            'version.*' => '설정 버전을 확인해 주세요.',
            'key.*' => '요청 번호가 올바르지 않습니다.',
            'resources.*.code.*' => '공간 코드는 영문 대문자로 시작하고 대문자, 숫자, 하이픈을 포함해 8자까지 입력할 수 있습니다.',
            'resources.*.capacity.*' => '정원은 1~6명 사이의 정수로 입력해 주세요.',
            'resources.*.rotation.*' => '회전은 90도 단위로 선택해 주세요.',
            'resources.*.features.*.*' => '지원하는 설비를 선택해 주세요.',
            'resources.*.x_mm.*' => '가로 좌표를 mm 단위로 입력해 주세요.',
            'resources.*.z_mm.*' => '세로 좌표를 mm 단위로 입력해 주세요.',
            'effective_on.*' => '영업시간 적용일을 지정해 주세요.',
            'opening_hours.*.opens.*' => '개점 시각은 30분 단위로 입력해 주세요.',
            'opening_hours.*.closes.*' => '마감 시각은 30분 단위로 입력해 주세요.',
            'opening_hours.*.weekday.*' => '각 요일은 한 번만 입력해 주세요.',
        ];
    }
}
