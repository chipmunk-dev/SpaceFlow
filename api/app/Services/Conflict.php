<?php

namespace App\Services;

use Illuminate\Http\JsonResponse;
use RuntimeException;

final class Conflict extends RuntimeException
{
    public function __construct(public readonly string $reason, public readonly array $details = [], ?string $message = null)
    {
        parent::__construct($message ?? match ($reason) {
            'FLOOR_CHANGED' => '운영 설정이 변경되었습니다. 공간과 시간을 다시 확인해 주세요.',
            'MEMBER_BUSY' => '이미 같은 시간에 예약한 공간이 있습니다.',
            'STALE_VERSION' => '다른 화면에서 예약이 변경되었습니다. 새 내역을 확인해 주세요.',
            'KEY_REUSED' => '다른 요청에 사용된 번호입니다. 다시 시도해 주세요.',
            'LOCKED' => '시작했거나 취소한 예약은 수정할 수 없습니다.',
            'RESOURCE_BLOCKED' => '선택한 시간에 점검 중입니다.',
            'ALREADY_RELEASED' => '이미 해제된 점검입니다.',
            default => '다른 회원이 먼저 예약했습니다. 다른 공간을 선택해 주세요.',
        });
    }

    public function render(): JsonResponse
    {
        return response()->json(['code' => $this->reason, 'message' => $this->getMessage()] + $this->details, 409);
    }

    public function report(): bool
    {
        return true;
    }
}
