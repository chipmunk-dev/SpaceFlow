<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

final readonly class TimeWindow
{
    public const ZONE = 'Asia/Seoul';

    public const DAYS = 14;

    public const MINUTES = 30;

    public const MAX_SLOTS = 8;

    private function __construct(public CarbonImmutable $start, public CarbonImmutable $end) {}

    /** @param array{starts_at:string,ends_at:string} $input */
    public static function from(array $input): self
    {
        $start = CarbonImmutable::parse($input['starts_at'])->setTimezone(self::ZONE);
        $end = CarbonImmutable::parse($input['ends_at'])->setTimezone(self::ZONE);

        return new self($start, $end);
    }

    public function check(bool $maintenance = false): void
    {
        $now = CarbonImmutable::now(self::ZONE);
        if ($this->start->lessThanOrEqualTo($now) || $this->start->greaterThanOrEqualTo($now->startOfDay()->addDays(self::DAYS))) {
            throw ValidationException::withMessages(['starts_at' => '오늘부터 14일 이내의 미래 시간을 선택해 주세요.']);
        }
        foreach (['starts_at' => $this->start, 'ends_at' => $this->end] as $field => $instant) {
            if ($instant->minute % self::MINUTES !== 0 || $instant->second !== 0) {
                throw ValidationException::withMessages([$field => '00분 또는 30분을 선택해 주세요.']);
            }
        }
        if ($this->end <= $this->start || ! $this->start->isSameDay($this->end)) {
            throw ValidationException::withMessages(['ends_at' => '같은 날 시작 시각보다 늦은 종료 시각을 선택해 주세요.']);
        }
        if (! $maintenance && $this->start->diffInMinutes($this->end) > self::MAX_SLOTS * self::MINUTES) {
            throw ValidationException::withMessages(['ends_at' => '한 번에 최대 4시간까지 예약할 수 있습니다.']);
        }
        if (! OperatingCalendar::forFloor()->allows($this->start, $this->end)) {
            throw ValidationException::withMessages(['starts_at' => '해당 날짜의 운영시간 안에서 선택해 주세요.']);
        }
    }

    /** @return list<string> */
    public function slots(): array
    {
        $result = [];
        for ($at = $this->start; $at < $this->end; $at = $at->addMinutes(self::MINUTES)) {
            $result[] = $at->utc()->toDateTimeString();
        }

        return $result;
    }
}
