<?php

namespace Tests\Unit;

use App\Services\TimeWindow;
use PHPUnit\Framework\TestCase;

class TimeWindowTest extends TestCase
{
    public function test_equivalent_offsets_produce_the_same_half_open_utc_slots(): void
    {
        $kst = TimeWindow::from(['starts_at' => '2027-02-01T10:00:00+09:00', 'ends_at' => '2027-02-01T11:00:00+09:00']);
        $utc = TimeWindow::from(['starts_at' => '2027-02-01T01:00:00Z', 'ends_at' => '2027-02-01T02:00:00Z']);

        $this->assertSame(['2027-02-01 01:00:00', '2027-02-01 01:30:00'], $kst->slots());
        $this->assertSame($kst->slots(), $utc->slots());
    }
}
