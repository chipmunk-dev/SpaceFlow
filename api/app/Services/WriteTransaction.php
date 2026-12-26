<?php

namespace App\Services;

use App\Models\Space;
use App\Models\User;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;

/**
 * Every writer takes floor, actor and resource locks in that order.
 * Serializing one actor also serializes retries of that actor's request key.
 */
final class WriteTransaction
{
    /** @param Closure(): array $action */
    public function run(User $actor, string $operation, array $payload, int $status, Closure $action, bool $exclusiveFloor = false): JsonResponse
    {
        ksort($payload);
        $key = ['actor_id' => $actor->id, 'request_key' => $payload['key']];
        $hash = hash('sha256', json_encode([$operation, $payload], JSON_THROW_ON_ERROR));

        try {
            return DB::transaction(function () use ($actor, $hash, $key, $action, $status, $exclusiveFloor, $payload): JsonResponse {
                $floor = DB::table('floors')->where('id', 1);
                if ($exclusiveFloor) {
                    $currentFloor = $floor->lockForUpdate()->firstOrFail();
                } else {
                    $currentFloor = $floor->sharedLock()->firstOrFail();
                }
                $locked = User::lockForUpdate()->findOrFail($actor->id);
                abort_unless($locked->role === $actor->role, 403);

                $previous = DB::table('request_keys')->where($key)->first();
                if ($previous && $previous->expires_at > now()->toDateTimeString()) {
                    if ($previous->request_hash !== $hash) {
                        throw new Conflict('KEY_REUSED');
                    }

                    return response()->json(json_decode($previous->response, true, flags: JSON_THROW_ON_ERROR), $previous->status)
                        ->header('Idempotency-Replayed', 'true');
                }

                // A replay above returns the committed response even if the operator has edited the floor since then.
                if (isset($payload['floor_version']) && (int) $payload['floor_version'] !== $currentFloor->version) {
                    throw new Conflict('FLOOR_CHANGED', ['current_version' => $currentFloor->version]);
                }

                $data = ['data' => $action()];
                DB::table('request_keys')->where('actor_id', $actor->id)->where('expires_at', '<=', now())->delete();
                DB::table('request_keys')->insert($key + [
                    'request_hash' => $hash, 'status' => $status,
                    'response' => json_encode($data, JSON_THROW_ON_ERROR), 'expires_at' => now()->addDay(),
                ]);

                return response()->json($data, $status);
            }, 3);
        } catch (UniqueConstraintViolationException $e) {
            if (! str_contains($e->getSql(), 'slot_claims')) {
                throw $e;
            }
            throw new Conflict(str_contains($e->getMessage(), 'one_booking_per_member') ? 'MEMBER_BUSY' : 'RESOURCE_BUSY');
        } catch (QueryException $e) {
            if (in_array((int) ($e->errorInfo[1] ?? 0), [1205, 1213], true)) {
                throw new ServiceUnavailableHttpException(1, '잠시 후 같은 요청을 다시 시도해 주세요.');
            }
            throw $e;
        }
    }

    public function lockSpaces(int ...$ids): void
    {
        $unique = array_unique($ids);
        sort($unique, SORT_NUMERIC);
        foreach ($unique as $id) {
            Space::where('floor_id', 1)->where('id', $id)->lockForUpdate()->firstOrFail();
        }
    }

    public function reserve(TimeWindow $window, int $space, ?int $bookingId, ?int $userId, ?int $blockId): void
    {
        $rows = [];
        foreach ($window->slots() as $slot) {
            $rows[] = ['resource_id' => $space, 'slot_start' => $slot, 'booking_id' => $bookingId,
                'user_id' => $userId, 'block_id' => $blockId];
        }
        DB::table('slot_claims')->insert($rows);
    }

    public function record(User $actor, string $action, int $entityId, ?array $before, array $after): void
    {
        DB::table('audit_logs')->insert([
            'actor_id' => $actor->id, 'action' => $action, 'entity_id' => $entityId,
            'before' => $before === null ? null : json_encode($before, JSON_THROW_ON_ERROR),
            'after' => json_encode($after, JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
    }
}
