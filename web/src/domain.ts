export const zones = { A: '조용한 구역', B: '창가', C: '집중 업무', M: '회의실' } as const
export const features = {
  power: '콘센트',
  window: '창가',
  monitor: '모니터',
  quiet: '통화 자제',
  display: '화면 공유',
} as const
export const statuses = {
  available: '예약 가능',
  taken: '예약됨',
  blocked: '점검 중',
  mine: '내 예약',
} as const
export const bookingStates = {
  upcoming: '예정',
  active: '이용 중',
  completed: '이용 완료',
  cancelled: '취소됨',
} as const
export type Zone = keyof typeof zones
export type Feature = keyof typeof features
export type Status = keyof typeof statuses
export type BookingState = keyof typeof bookingStates
export type Mode = 'map' | 'list'
export type Member = { id: number; email: string; name: string; role: 'member' | 'operator' }
export type Space = {
  id: number
  code: string
  zone: Zone
  kind: 'desk' | 'room'
  capacity: number
  features: Feature[]
  x_mm: number
  z_mm: number
  width_mm: number
  depth_mm: number
  rotation: number
}
export type DayHours = { weekday: number; opens: string; closes: string; closed: number }
export type Floor = {
  id: number
  name: string
  level: string
  timezone: string
  width_mm: number
  depth_mm: number
  now: string
  today: string
  days: number
  step_minutes: number
  max_slots: number
  version?: number
  calendar?: Record<string, DayHours>
  opening_hours: DayHours[]
  resources: Space[]
}
export type Availability = {
  checked_at: string
  available_count: number
  my_booking_ids: number[]
  items: { resource_id: number; status: Status; first_conflict?: Range & { kind: 'block' | 'booking' } }[]
}
export type Range = { starts_at: string; ends_at: string }
export type Slot = { date: string; start: number; duration: number }
export type Selection = Slot & { space: number; party: number }
export type ReservationInput = Range & { resource_id: number; party_size: number; floor_version?: number }
export type Booking = ReservationInput & {
  id: number
  code: string
  zone: Zone
  version: number
  status: BookingState
  cancelled_at: string | null
}
export type BookingPage = {
  data: Booking[]
  meta: { total: number; current_page: number; last_page: number }
}
export type Block = Range & { resource_id: number; id: number; reason: string; code: string }
export type Overview = {
  date: string
  bookings: Booking[]
  blocks: Block[]
  stats: { reserved: number; blocked: number; capacity: number; rate: number | null }
}

const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (minutes: number) => pad(Math.trunc(minutes / 60)) + ':' + pad(minutes % 60)
export const lengthText = (minutes: number) =>
  [minutes >= 60 && Math.floor(minutes / 60) + '시간', minutes % 60 > 0 && (minutes % 60) + '분']
    .filter(Boolean)
    .join(' ')
export const fromTime = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const dayNum = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay()
export const dateText = (date: string) =>
  Number(date.slice(5, 7)) + '월 ' + Number(date.slice(-2)) + '일 (' + weekdays[dayNum(date)] + ')'
export const addDays = (date: string, count: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + count * 86400000).toISOString().slice(0, 10)

// The reservation API always uses KST calendar dates. A visitor's device timezone never changes the requested seat.
export function seoul(instant: string | number) {
  const local = new Date(new Date(instant).getTime() + 9 * 3600000).toISOString()
  return { date: local.slice(0, 10), minutes: fromTime(local.slice(11, 16)) }
}
export function slotFor(value: Range): Slot {
  const start = seoul(value.starts_at)
  return { date: start.date, start: start.minutes, duration: seoul(value.ends_at).minutes - start.minutes }
}
export function payload(slot: Slot): Range {
  const iso = (time: number) => slot.date + 'T' + clock(time) + ':00+09:00'
  return { starts_at: iso(slot.start), ends_at: iso(slot.start + slot.duration) }
}
export const hoursText = (time: Slot) => clock(time.start) + ' – ' + clock(time.start + time.duration)

export function schedule(floor: Floor, date: string) {
  const hours =
    floor.calendar?.[date] ?? floor.opening_hours.find((day) => day.weekday === (dayNum(date) || 7))
  const step = floor.step_minutes
  if (!hours || hours.closed || date < floor.today || date >= addDays(floor.today, floor.days))
    return { times: [] as number[], close: 0 }
  const current = seoul(floor.now)
  const first = date === current.date ? (Math.floor(current.minutes / step) + 1) * step : 0
  const open = Math.max(first, fromTime(hours.opens))
  const close = fromTime(hours.closes)
  return {
    times: Array.from({ length: Math.max(0, (close - open) / step) }, (_, i) => open + step * i),
    close,
  }
}

export function sanitizeSlot(floor: Floor, requested: Slot): Slot | null {
  const days = Array.from({ length: floor.days }, (_, n) => addDays(floor.today, n))
  const options = [...days.filter((d) => d >= requested.date), ...days.filter((d) => d < requested.date)]
  for (const date of options) {
    const { times, close } = schedule(floor, date)
    if (!times.length) continue
    const start = times.includes(requested.start) ? requested.start : times[0]
    const steps = Math.max(1, Math.floor(requested.duration / floor.step_minutes))
    const duration = Math.min(steps * floor.step_minutes, close - start, floor.step_minutes * floor.max_slots)
    return { date, start, duration }
  }
  return null
}

export const availableFor = (space: Space, zone: 'all' | Zone, party: number, equipment: Feature[]) =>
  (zone === 'all' || space.zone === zone) &&
  space.capacity >= party &&
  equipment.every((f) => space.features.includes(f))

export function seatLabel(space: Space, status?: Status) {
  const capacity = space.kind === 'room' ? space.capacity + '인' : '1인석'
  return (
    space.code + ' ' + (status ? statuses[status] : '조회 중') + ' ' + zones[space.zone] + ' · ' + capacity
  )
}

export const distanceInMeters = (a: Space, b: Space) => Math.hypot(a.x_mm - b.x_mm, a.z_mm - b.z_mm) / 1000

export function recommendationReason(selected: Space, candidate: Space) {
  const zone =
    candidate.zone === selected.zone
      ? candidate.zone === 'B'
        ? '같은 창가'
        : candidate.zone === 'M'
          ? '다른 회의실'
          : '같은 구역'
      : zones[candidate.zone]
  const common = selected.features.filter(
    (f) => candidate.features.includes(f) && !(f === 'window' && candidate.zone === 'B'),
  )
  const details: string[] = common.map((f) => (f === 'power' ? '전원 있음' : features[f]))
  if (!details.length && candidate.kind === 'room') details.push('최대 ' + candidate.capacity + '인')
  return [zone, ...details].join(' · ')
}

export function alternatives(selected: Space, spaces: Space[], availability: Map<number, Status>) {
  const dist = (s: Space) => distanceInMeters(selected, s)
  const points = (s: Space) =>
    (s.zone === selected.zone ? 4 : 0) +
    (selected.features.every((f) => s.features.includes(f)) ? 2 : 0) +
    (dist(s) <= 3 ? 1 : 0)
  return spaces
    .filter((s) => s.kind === selected.kind && s.id !== selected.id && availability.get(s.id) === 'available')
    .sort((a, b) => points(b) - points(a) || dist(a) - dist(b) || a.code.localeCompare(b.code))
    .slice(0, 3)
}
