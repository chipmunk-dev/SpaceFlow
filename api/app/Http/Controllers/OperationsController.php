<?php

namespace App\Http\Controllers;

use App\Http\Requests\BlockRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\MaintenanceService;
use App\Services\OccupancyReport;
use App\Services\TimeWindow;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OperationsController extends Controller
{
    public function index(Request $request, OccupancyReport $report): JsonResponse
    {
        $params = $request->validate(['date' => ['required', 'date_format:Y-m-d'], 'zone' => ['sometimes', 'in:A,B,C,M']]);
        $zone = $params['zone'] ?? null;
        $day = CarbonImmutable::parse($params['date'], TimeWindow::ZONE);
        $start = $day->utc();
        $end = $start->addDay();

        // A concurrent release must not change the totals halfway through a day report.
        return DB::transaction(function () use ($params, $day, $start, $end, $report, $zone): JsonResponse {
            $bookings = Booking::with('space')->where('starts_at', '>=', $start)->where('starts_at', '<', $end)
                ->when($zone, fn ($q) => $q->whereHas('space', fn ($s) => $s->where('zone', $zone)))
                ->whereNull('cancelled_at')->orderBy('starts_at')->orderBy('id')->get();
            $blocks = DB::table('blocks')->join('resources', 'resources.id', '=', 'blocks.resource_id')
                ->when($zone, fn ($query) => $query->where('resources.zone', $zone))
                ->whereNull('released_at')->where('starts_at', '>=', $start)->where('starts_at', '<', $end)
                ->orderBy('starts_at')->get(['blocks.id', 'resource_id', 'code', 'starts_at', 'ends_at', 'reason'])
                ->map(function (object $block): object {
                    $block->starts_at = CarbonImmutable::parse($block->starts_at)->toIso8601ZuluString();
                    $block->ends_at = CarbonImmutable::parse($block->ends_at)->toIso8601ZuluString();

                    return $block;
                });

            return response()->json(['data' => ['date' => $params['date'], 'bookings' => BookingResource::collection($bookings)->resolve(),
                'blocks' => $blocks, 'stats' => $report->range($day, $day, $zone)['total']]]);
        });
    }

    public function stats(Request $request, OccupancyReport $report): JsonResponse
    {
        $params = $request->validate(['from' => ['required', 'date_format:Y-m-d'], 'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'zone' => ['sometimes', 'in:A,B,C,M']]);
        $from = CarbonImmutable::parse($params['from'], TimeWindow::ZONE);
        $to = CarbonImmutable::parse($params['to'], TimeWindow::ZONE);
        if ($from->diffInDays($to) > 30) {
            throw ValidationException::withMessages(['to' => '한 번에 최대 31일을 조회할 수 있습니다.']);
        }

        return DB::transaction(fn (): JsonResponse => response()->json(['data' => $report->range($from, $to, $params['zone'] ?? null)]));
    }

    public function store(BlockRequest $request, MaintenanceService $service): JsonResponse
    {
        return $service->create($request->user(), $request->validated());
    }

    public function destroy(BlockRequest $request, int $block, MaintenanceService $service): JsonResponse
    {
        return $service->release($request->user(),$block,$request->validated());
    }
}
