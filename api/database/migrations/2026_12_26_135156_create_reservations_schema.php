<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('floors', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 60);
            $table->string('level', 8);
            $table->unsignedInteger('width_mm');
            $table->unsignedInteger('depth_mm');
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
        });
        Schema::create('opening_hours', function (Blueprint $table): void {
            $table->foreignId('floor_id')->constrained();
            $table->unsignedTinyInteger('weekday');
            $table->time('opens');
            $table->time('closes');
            $table->boolean('closed')->default(false);
            $table->primary(['floor_id', 'weekday']);
        });
        Schema::create('resources', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('floor_id')->constrained();
            $table->string('code', 12);
            $table->enum('kind', ['desk', 'room']);
            $table->string('zone', 8);
            $table->unsignedTinyInteger('capacity');
            $table->json('features');
            $table->unsignedInteger('x_mm');
            $table->unsignedInteger('z_mm');
            $table->unsignedInteger('width_mm');
            $table->unsignedInteger('depth_mm');
            $table->unsignedSmallInteger('rotation')->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
            $table->unique(['floor_id', 'code']);
        });
        Schema::create('bookings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('resource_id')->constrained();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->unsignedTinyInteger('party_size');
            $table->unsignedInteger('version')->default(1);
            $table->dateTime('cancelled_at')->nullable();
            $table->timestamps();
            $table->unique(['id', 'user_id', 'resource_id'], 'booking_owner_space');
            $table->index(['user_id', 'starts_at']);
            $table->index(['resource_id', 'starts_at']);
        });
        Schema::create('blocks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('resource_id')->constrained();
            $table->foreignId('created_by')->constrained('users');
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->string('reason', 100);
            $table->dateTime('released_at')->nullable();
            $table->timestamps();
            $table->unique(['id', 'resource_id']);
        });
        Schema::create('slot_claims', function (Blueprint $table): void {
            $table->unsignedBigInteger('resource_id');
            $table->dateTime('slot_start');
            $table->unsignedBigInteger('booking_id')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('block_id')->nullable();
            $table->primary(['resource_id', 'slot_start']);
            $table->unique(['user_id', 'slot_start'], 'one_booking_per_member');
            $table->index(['slot_start', 'resource_id']);
            $table->foreign(['booking_id', 'user_id', 'resource_id'], 'claims_booking')
                ->references(['id', 'user_id', 'resource_id'])->on('bookings');
            $table->foreign(['block_id', 'resource_id'], 'claims_block')
                ->references(['id', 'resource_id'])->on('blocks');
        });
        DB::statement('ALTER TABLE slot_claims ADD CONSTRAINT single_origin CHECK (
            (booking_id IS NOT NULL AND user_id IS NOT NULL AND block_id IS NULL)
            OR (booking_id IS NULL AND user_id IS NULL AND block_id IS NOT NULL)
        )');
        DB::statement('ALTER TABLE bookings ADD CONSTRAINT booking_range CHECK (starts_at < ends_at AND party_size > 0)');
        DB::statement('ALTER TABLE blocks ADD CONSTRAINT block_range CHECK (starts_at < ends_at)');
        Schema::create('request_keys', function (Blueprint $table): void {
            $table->foreignId('actor_id')->constrained('users');
            $table->uuid('request_key');
            $table->char('request_hash', 64);
            $table->unsignedSmallInteger('status');
            $table->json('response');
            $table->dateTime('expires_at')->index();
            $table->primary(['actor_id', 'request_key']);
        });
        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('actor_id')->constrained('users');
            $table->string('action', 40);
            $table->unsignedBigInteger('entity_id');
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->dateTime('created_at');
            $table->index(['action', 'entity_id']);
        });
    }

    public function down(): void
    {
        foreach (['audit_logs', 'request_keys', 'slot_claims', 'blocks', 'bookings', 'resources', 'opening_hours', 'floors'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
