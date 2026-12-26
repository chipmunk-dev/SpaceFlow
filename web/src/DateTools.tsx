import { CalendarDays, ChevronDown, Clock3, Timer } from 'lucide-react'
import { addDays, clock, dateText, lengthText, schedule, type Floor, type Slot } from './domain'

export function DateSelect({
  floor,
  date,
  change,
  history = false,
}: {
  floor: Floor
  date: string
  change: (date: string) => void
  history?: boolean
}) {
  const days = Array.from({ length: floor.days + (history ? 7 : 0) }, (_, n) =>
    addDays(floor.today, n - (history ? 7 : 0)),
  )
  return (
    <label className="date-select">
      <CalendarDays />
      <select aria-label="날짜" value={date} onChange={(e) => change(e.target.value)}>
        {days.map((d) => {
          const disabled = !history && !schedule(floor, d).times.length
          return (
            <option value={d} key={d} disabled={disabled}>
              {dateText(d)}
              {disabled
                ? ' · 마감'
                : d === floor.today
                  ? ' · 오늘'
                  : d === days[history ? 8 : 1]
                    ? ' · 내일'
                    : ''}
            </option>
          )
        })}
      </select>
      <ChevronDown />
    </label>
  )
}

export function DateTools({
  floor,
  time,
  change,
}: {
  floor: Floor
  time: Slot
  change: (change: Partial<Slot>) => void
}) {
  const { times, close } = schedule(floor, time.date)
  const count = Math.min(floor.max_slots, (close - time.start) / floor.step_minutes)
  return (
    <div className="time-select">
      <DateSelect floor={floor} date={time.date} change={(date) => change({ date })} />
      <label>
        <Clock3 />
        <select
          aria-label="시작 시간"
          value={time.start}
          onChange={(e) => change({ start: Number(e.target.value) })}
        >
          {times.map((n) => (
            <option key={n} value={n}>
              {clock(n)}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
      <label>
        <Timer />
        <select
          aria-label="이용 시간"
          value={time.duration}
          onChange={(e) => change({ duration: Number(e.target.value) })}
        >
          {Array.from({ length: count }, (_, i) => (i + 1) * floor.step_minutes).map((n) => (
            <option key={n} value={n}>
              {lengthText(n)}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
    </div>
  )
}
