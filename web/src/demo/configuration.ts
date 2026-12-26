import { ApiError } from '../ApiError'
import {
  addDays,
  features,
  fromTime,
  payload,
  seoul,
  slotFor,
  type Booking,
  type Block,
  type DayHours,
  type Floor,
  type Zone,
} from '../domain'
import {
  dayIndex,
  editOf,
  hoursAt,
  invalidHours,
  layoutErrors,
  nextYear,
  reservedRate,
  totalOf,
  type DayReport,
  type FloorPatch,
  type Impact,
  type ManagedSpace,
  type Report,
  type Review,
  type Settings,
} from '../management'
import fixed from './fixed.json'
import layout from './lounge.json'

type Closure = Block & { released?: number }
const today = () => seoul(Date.now()).date
const now = () => new Date().toISOString()
const at = (date: string, minute: number) =>
  Date.parse(payload({ date, start: minute, duration: 30 }).starts_at)

export function demoConfiguration(bookings: () => Booking[], closures: Closure[]) {
  let state: Settings = {
    version: layout.version,
    today: today(),
    resources: layout.resources.map((s) => ({ ...s, active: true })) as ManagedSpace[],
    opening_hours: layout.opening_hours,
    upcoming_hours: [],
    fixed,
    history: [],
  }
  const changes: { at: number; previous: ManagedSpace[] }[] = []
  const forDay = (config: Settings, date: string) => hoursAt(config, date)[dayIndex(date) - 1]

  function settings(): Settings {
    const date = today()
    return structuredClone({
      ...state,
      today: date,
      opening_hours: hoursAt(state, date),
      upcoming_hours: state.upcoming_hours.filter((h) => h.effective_on > date),
    })
  }
  function floor(): Floor {
    const date = today()
    const calendar: Record<string, DayHours> = {}
    for (let i = 0; i < layout.days; i++) {
      const key = addDays(date, i)
      calendar[key] = forDay(state, key)
    }
    return structuredClone({
      ...layout,
      version: state.version,
      today: date,
      now: now(),
      calendar,
      opening_hours: hoursAt(state, date),
      resources: state.resources.filter((s) => s.active),
    })
  }
  function assess(patch: FloorPatch) {
    if (patch.version !== state.version)
      throw new ApiError(
        409,
        'STALE_VERSION',
        '다른 화면에서 운영 설정이 변경됐습니다. 최신 설정을 불러와 주세요.',
      )
    const changed = patch.resources
    if (!changed.length && !patch.opening_hours.length)
      throw new ApiError(422, 'EMPTY', '변경된 항목이 없습니다.')
    if (
      new Set(changed.map((s) => s.id)).size !== changed.length ||
      changed.some(
        (s) =>
          !state.resources.some((old) => s.id === old.id) ||
          s.features.some((value) => !Object.hasOwn(features, value)),
      )
    )
      throw new ApiError(422, 'INVALID', '공간과 설비를 확인해 주세요.')
    const next = structuredClone(state)
    const byId = new Map(patch.resources.map((s) => [s.id, s]))
    next.resources = state.resources.map((s) => ({ ...s, ...structuredClone(byId.get(s.id)) }))
    const errors = layoutErrors(layout, next.resources, next.fixed)
    if (errors.size) throw new ApiError(422, 'LAYOUT', errors.values().next().value!)
    if (
      next.resources.some(
        (s) =>
          !Number.isInteger(s.capacity) ||
          s.capacity < 1 ||
          s.capacity > 6 ||
          (s.kind === 'desk' && s.capacity !== 1) ||
          ![0, 90, 180, 270].includes(s.rotation),
      )
    )
      throw new ApiError(422, 'INVALID', '공간 정원과 회전 각도를 확인해 주세요.')
    const effective = patch.opening_hours.length ? patch.effective_on : null
    if (
      patch.opening_hours.length &&
      (!effective ||
        effective <= today() ||
        effective > nextYear(today()) ||
        new Set(patch.opening_hours.map((h) => h.weekday)).size !== patch.opening_hours.length ||
        patch.opening_hours.some(
          (h) =>
            invalidHours(h) ||
            !Number.isInteger(h.weekday) ||
            h.weekday < 1 ||
            h.weekday > 7 ||
            ![0, 1].includes(h.closed),
        ))
    )
      throw new ApiError(422, 'HOURS', '내일 이후의 적용일과 개점·마감 시각을 확인해 주세요.')
    if (effective) {
      for (const row of patch.opening_hours) {
        next.upcoming_hours = next.upcoming_hours.filter(
          (h) => h.weekday !== row.weekday || h.effective_on !== effective,
        )
        next.upcoming_hours.push({ ...row, effective_on: effective })
      }
      next.upcoming_hours.sort(
        (a, b) => a.effective_on.localeCompare(b.effective_on) || a.weekday - b.weekday,
      )
    }
    const impacts: Impact[] = []
    function inspect(item: Booking | Closure) {
      const booking = 'party_size' in item
      if (Date.parse(item.ends_at) <= Date.now() || (booking ? item.cancelled_at : item.released)) return
      const old = state.resources.find((s) => s.id === item.resource_id)!
      const edited = next.resources.find((s) => s.id === item.resource_id)!
      const { start, duration, date } = slotFor(item)
      const hours = forDay(next, date)
      const outside =
        effective &&
        date >= effective &&
        patch.opening_hours.some((h) => h.weekday === dayIndex(date)) &&
        (hours.closed || start < fromTime(hours.opens) || start + duration > fromTime(hours.closes))
      if (!byId.has(item.resource_id) && !outside) return
      const moved = edited.x_mm !== old.x_mm || edited.z_mm !== old.z_mm || edited.rotation !== old.rotation
      const reason = !edited.active
        ? '운영 중지 불가'
        : booking && item.party_size > edited.capacity
          ? '기존 예약 ' + item.party_size + '명 · 새 정원 ' + edited.capacity + '명'
          : outside
            ? '새 영업시간 밖'
            : moved && Date.parse(item.starts_at) <= Date.now()
              ? '사용 중 이동 불가'
              : null
      impacts.push({
        kind: booking ? 'booking' : 'block',
        id: item.id,
        resource_id: item.resource_id,
        code: old.code,
        starts_at: item.starts_at,
        ends_at: item.ends_at,
        blocking: !!reason,
        reason: reason ?? (moved ? '위치 변경 · 일정 유지' : '공간 정보 변경 · 일정 유지'),
      })
    }
    bookings().forEach(inspect)
    closures.forEach(inspect)
    impacts.sort((a, b) => Number(b.blocking) - Number(a.blocking) || a.starts_at.localeCompare(b.starts_at))
    const review: Review = {
      changed_spaces: patch.resources.length,
      changed_days: patch.opening_hours.length,
      effective_on: effective ?? null,
      affected_count: impacts.length,
      blocking_count: impacts.filter((i) => i.blocking).length,
      impacts,
    }
    return { next, review }
  }
  function apply(patch: FloorPatch, operator: string) {
    const { next, review } = assess(patch)
    if (review.blocking_count)
      throw new ApiError(409, 'FLOOR_CONFLICT', '기존 예약이나 점검과 충돌합니다.', review)
    const when = now()
    next.version++
    const baseline = hoursAt(state, review.effective_on ?? today())
    const before = {
      resources: patch.resources.map((item) => editOf(resource(item.id))),
      opening_hours: patch.opening_hours.map((row) => baseline[row.weekday - 1]),
    }
    const after = structuredClone({ resources: patch.resources, opening_hours: patch.opening_hours })
    next.history.unshift({
      before,
      after,
      version: next.version,
      operator,
      at: when,
      codes: patch.resources.map((s) => s.code),
      weekdays: patch.opening_hours.map((h) => h.weekday),
      effective_on: review.effective_on,
    })
    next.history = next.history.slice(0, 20)
    changes.push({ at: Date.parse(when), previous: state.resources })
    state = next
    return { ...review, version: state.version }
  }

  function stats(from: string, to: string, zone?: Zone): Report {
    if (to < from || addDays(from, 30) < to)
      throw new ApiError(422, 'RANGE', '한 번에 최대 31일을 조회할 수 있습니다.')
    const days: DayReport[] = []
    const matches = (id: number) => !zone || state.resources.find((s) => s.id === id)?.zone === zone
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const hours = forDay(state, date)
      const reserved = bookings()
        .filter((b) => !b.cancelled_at && matches(b.resource_id) && slotFor(b).date === date)
        .reduce((n, b) => n + slotFor(b).duration / 30, 0)
      const blocked = closures
        .filter((b) => matches(b.resource_id) && slotFor(b).date === date)
        .reduce(
          (n, b) =>
            n +
            Math.max(
              0,
              (Math.min(Date.parse(b.ends_at), b.released ?? Infinity) - Date.parse(b.starts_at)) / 1800000,
            ),
          0,
        )
      let capacity = 0
      if (!hours.closed) {
        for (let i = fromTime(hours.opens); i < fromTime(hours.closes); i += 30) {
          const slot = at(date, i)
          const resources = changes.find((change) => change.at > slot)?.previous ?? state.resources
          capacity += resources.filter((s) => s.active && (!zone || s.zone === zone)).length
        }
      }
      capacity = Math.max(0, capacity - blocked)
      days.push({ date, capacity, blocked, reserved, rate: reservedRate(reserved, capacity) })
    }
    return { from, to, zone: zone ?? null, days, total: totalOf(days) }
  }
  function resource(id: number) {
    return state.resources.find((s) => s.id === id)!
  }
  return { floor, settings, stats, apply, assess, resource }
}
