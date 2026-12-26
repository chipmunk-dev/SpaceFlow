<?php

namespace App\Http\Controllers;

use App\Http\Requests\FloorSettingsRequest;
use App\Services\FloorSettings;
use Illuminate\Http\JsonResponse;

class FloorSettingsController extends Controller
{
    public function show(int $floor, FloorSettings $settings): JsonResponse
    {
        return response()->json(['data' => $settings->read($floor)]);
    }

    public function preview(FloorSettingsRequest $request, int $floor, FloorSettings $settings): JsonResponse
    {
        return response()->json(['data' => $settings->preview($floor, $request->validated())]);
    }

    public function update(FloorSettingsRequest $request, int $floor, FloorSettings $settings): JsonResponse
    {
        return $settings->update($request->user(), $floor, $request->validated());
    }
}
