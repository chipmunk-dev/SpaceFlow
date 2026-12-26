<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('opening_hour_versions', function (Blueprint $table): void {
            $table->foreignId('floor_id')->constrained();
            $table->unsignedTinyInteger('weekday');
            $table->date('effective_on');
            $table->time('opens');
            $table->time('closes');
            $table->boolean('closed');
            $table->unsignedInteger('floor_version');
            $table->primary(['floor_id', 'weekday', 'effective_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('opening_hour_versions');
    }
};
