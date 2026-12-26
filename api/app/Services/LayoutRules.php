<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

final class LayoutRules
{
    /** Edges are in millimetres from the north-west corner. */
    public const FIXED = [
        ['label' => '창틀', 'x' => 0, 'z' => 0, 'width' => 18000, 'depth' => 400],
        ['label' => '출입구', 'x' => 4050, 'z' => 11000, 'width' => 2800, 'depth' => 1000],
        ['label' => '칸막이', 'x' => 7650, 'z' => 3920, 'width' => 140, 'depth' => 7480],
        ['label' => '화분', 'x' => 180, 'z' => 3250, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 7360, 'z' => 3250, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 13010, 'z' => 3270, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 17130, 'z' => 3100, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 140, 'z' => 11120, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 7360, 'z' => 11070, 'width' => 700, 'depth' => 700],
        ['label' => '화분', 'x' => 12800, 'z' => 11230, 'width' => 700, 'depth' => 700],
    ];

    /** @return array{x:int,z:int,width:int,depth:int} */
    public function footprint(array $space): array
    {
        $desk = $space['kind'] === 'desk';
        $half = intdiv($space['width_mm'], 2) + ($desk ? 100 : 0);
        $front = intdiv($space['depth_mm'], 2) + ($desk ? 150 : 0);
        $back = intdiv($space['depth_mm'], 2) + ($desk ? 820 : 0);
        [$left,$top,$right,$bottom] = match ($space['rotation']) {
            90 => [-$back, -$half, $front, $half],
            180 => [-$half, -$back, $half, $front],
            270 => [-$front, -$half, $back, $half],
            default => [-$half, -$front, $half, $back],
        };

        return ['x' => $space['x_mm'] + $left, 'z' => $space['z_mm'] + $top, 'width' => $right - $left, 'depth' => $bottom - $top];
    }

    public function check(array $spaces, object $floor): void
    {
        $occupied = self::FIXED;
        $codes = [];
        $errors = [];
        foreach ($spaces as $space) {
            $label = $space['code'];
            $key = 'resources.'.$space['id'];
            if (isset($codes[$label])) {
                $errors[$key.'.code'] = $label.' 코드를 이미 사용 중입니다.';
            }
            $codes[$label] = true;
            if ($space['kind'] === 'desk' && $space['capacity'] !== 1) {
                $errors[$key.'.capacity'] = '개인 좌석의 정원은 한 명입니다.';
            }
            $box = $this->footprint($space);
            if ($box['x'] < 100 || $box['z'] < 100 || $floor->width_mm - 100 < $box['x'] + $box['width'] || $floor->depth_mm - 100 < $box['z'] + $box['depth']) {
                $errors[$key.'.position'] = $label.'의 배치가 벽을 벗어납니다. 의자 공간도 확인해 주세요.';
            } else {
                foreach ($occupied as $prior) {
                    if ($this->intersects($box, $prior)) {
                        $errors[$key.'.position'] = $label.' 배치가 '.$prior['label'].' 영역과 겹칩니다.';
                        break;
                    }
                }
            }
            $occupied[] = $box + ['label' => $label];
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function intersects(array $a, array $b): bool
    {
        return $a['x'] < $b['x'] + $b['width'] && $b['x'] < $a['x'] + $a['width']
            && $a['z'] < $b['z'] + $b['depth'] && $b['z'] < $a['z'] + $a['depth'];
    }
}
