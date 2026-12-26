<?php

namespace App\Http\Controllers;

use App\Http\Requests\RangeRequest;
use App\Models\Space;
use App\Services\AvailabilityService;
use App\Services\OperatingCalendar;
use App\Services\TimeWindow;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class FloorController extends Controller
{
    public function show(int $floor): JsonResponse
    {
        // Read the version, date-specific hours and resource list from the same snapshot.
        return DB::transaction(function () use ($floor): JsonResponse {
            $info = DB::table('floors')->find($floor);
            abort_unless($info, 404);
            $calendar = OperatingCalendar::forFloor($floor);
            $now = CarbonImmutable::now(TimeWindow::ZONE);

            return response()->json(['data' => [
                'id' => $info->id, 'name' => $info->name, 'level' => $info->level, 'width_mm' => $info->width_mm,
                'depth_mm' => $info->depth_mm, 'version' => $info->version,
                'timezone' => TimeWindow::ZONE,
                'now' => $now->utc()->toIso8601ZuluString(),
                'today' => $now->toDateString(),
                'days' => TimeWindow::DAYS, 'step_minutes' => TimeWindow::MINUTES, 'max_slots' => TimeWindow::MAX_SLOTS,
                'opening_hours' => $calendar->week($now->toDateString()),
                'calendar' => $calendar->dates($now, TimeWindow::DAYS),
                'resources' => Space::query()->where('floor_id', $floor)->where('active', true)->orderBy('id')->get(),
            ]]);
        });
    }

    public function availability(RangeRequest $request, AvailabilityService $service): JsonResponse
    {
        return DB::transaction(fn (): JsonResponse => response()->json(['data' => $service->read($request->user(), $request->validated())]));
    }
}
