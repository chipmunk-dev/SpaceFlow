<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MaintenanceService
{
    public function __construct(private readonly WriteTransaction $writes) {}

    public function create(User $operator, array $input): JsonResponse
    {
        return $this->writes->run($operator, 'block.create', $input, 201, function () use ($operator, $input): array {
            $id = (int) $input['resource_id'];
            $this->writes->lockSpaces($id);
            if (! DB::table('resources')->where('id', $id)->value('active')) {
                throw ValidationException::withMessages(['resource_id' => '운영 중인 공간만 점검할 수 있습니다.']);
            }
            $window = TimeWindow::from($input);
            $window->check(true);
            $occupied = DB::table('slot_claims')->where('resource_id', $id)
                ->whereIn('slot_start', $window->slots())->orderBy('slot_start')->lockForUpdate()->first();
            if ($occupied) {
                $time = CarbonImmutable::parse($occupied->slot_start, 'UTC')->setTimezone(TimeWindow::ZONE);
                throw new Conflict($occupied->block_id ? 'RESOURCE_BLOCKED' : 'RESOURCE_BUSY', [
                    'slot_start' => $time->toIso8601ZuluString(),
                ], $time->format('H:i').'~'.$time->addMinutes(30)->format('H:i').'에 '.($occupied->block_id ? '점검이' : '예약이').' 있습니다. 다른 시간을 선택해 주세요.');
            }
            $data = [
                'resource_id' => $id, 'created_by' => $operator->id, 'reason' => $input['reason'],
                'starts_at' => $window->start->utc()->toDateTimeString(), 'ends_at' => $window->end->utc()->toDateTimeString(),
            ];
            $block = DB::table('blocks')->insertGetId($data + ['created_at' => now(), 'updated_at' => now()]);
            $this->writes->reserve($window, $id, null, null, $block);
            $this->writes->record($operator, 'block.create', $block, null, $data);

            return ['id' => $block, 'resource_id' => $id, 'reason' => $input['reason'],
                'starts_at' => $window->start->toIso8601ZuluString(), 'ends_at' => $window->end->toIso8601ZuluString()];
        });
    }

    public function release(User $operator, int $id, array $input): JsonResponse
    {
        return $this->writes->run($operator, 'block.release/'.$id, $input, 200, function () use ($operator, $id): array {
            $block = DB::table('blocks')->where('id', $id)->lockForUpdate()->first();
            abort_unless($block, 404);
            $this->writes->lockSpaces($block->resource_id);
            $now = CarbonImmutable::now();
            if ($block->released_at || $block->ends_at <= $now->toDateTimeString()) {
                throw new Conflict('ALREADY_RELEASED');
            }
            $boundary = $now->ceilMinutes(TimeWindow::MINUTES);
            DB::table('slot_claims')->where('block_id', $id)->where('slot_start', '>=', $boundary)->delete();
            DB::table('blocks')->where('id', $id)->update(['released_at' => $now, 'updated_at' => $now]);
            $result = ['id' => $id, 'released_at' => $now->toIso8601ZuluString(), 'available_from' => $boundary->toIso8601ZuluString()];
            $this->writes->record($operator, 'block.release', $id, (array) $block, $result);

            return $result;
        });
    }
}
