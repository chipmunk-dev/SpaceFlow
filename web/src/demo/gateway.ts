import { demoConfiguration } from './configuration'
import { ApiError } from '../ApiError'
import type { httpApi } from '../http'
import {
  addDays,
  payload,
  sanitizeSlot,
  seoul,
  slotFor,
  type Availability,
  type Block,
  type Booking,
  type BookingState,
  type Member,
  type Range,
  type ReservationInput,
} from '../domain'

type Entry = { owner: number; booking: Booking }
type Closure = Block & { released?: number }
const time = (value: string) => Date.parse(value)
const overlaps = (a: Range, b: Range) =>
  time(a.starts_at) < time(b.ends_at) && time(b.starts_at) < time(a.ends_at)
const asUtc = (range: Range) => ({
  starts_at: new Date(range.starts_at).toISOString(),
  ends_at: new Date(range.ends_at).toISOString(),
})
const now = () => new Date().toISOString()
const bookingState = (b: Booking): BookingState =>
  b.cancelled_at
    ? 'cancelled'
    : time(b.ends_at) <= Date.now()
      ? 'completed'
      : time(b.starts_at) <= Date.now()
        ? 'active'
        : 'upcoming'

function fail(status: number, code: string, message: string): never {
  throw new ApiError(status, code, message)
}

export function createDemo() {
  const accounts: Member[] = [
    { id: 1, name: '김민지', role: 'member', email: 'minji@spaceflow.test' },
    { id: 2, name: '이현우', role: 'member', email: 'hyunwoo@spaceflow.test' },
    { id: 3, name: '박서연', role: 'operator', email: 'seoyeon@spaceflow.test' },
  ]
  let current: Member | null = null
  let id = 0
  const entries: Entry[] = []
  const closures: Closure[] = []
  const replay = new Map<string, { body: string; value: unknown }>()
  const configuration = demoConfiguration(() => entries.map((e) => e.booking), closures)
  const floor = configuration.floor
  const space = (key: number) =>
    floor().resources.find((s) => s.id === key) ?? fail(404, 'MISSING', '해당 공간을 찾을 수 없습니다.')
  const actor = () => current ?? fail(401, 'EXPIRED', '체험 계정을 선택해 주세요.')
  function requireRole(role: Member['role']) {
    if (actor().role !== role) fail(403, 'FORBIDDEN', '이 계정으로 사용할 수 없는 기능입니다.')
    return actor().id
  }
  function owned(bookingId: number) {
    const owner = requireRole('member')
    return (
      entries.find((e) => e.owner === owner && e.booking.id === bookingId)?.booking ??
      fail(404, 'MISSING', '해당 예약을 찾을 수 없습니다.')
    )
  }
  function editable(previous: Booking) {
    const original = owned(previous.id)
    if (original.version !== previous.version)
      fail(409, 'STALE_VERSION', '예약이 변경되었습니다. 새 내역을 확인해 주세요.')
    if (bookingState(original) !== 'upcoming')
      fail(409, 'LOCKED', '시작했거나 취소한 예약은 수정할 수 없습니다.')
    return original
  }
  function once<T>(key: string, input: unknown, write: () => T): T {
    const request = actor().id + '/' + key
    const body = JSON.stringify(input)
    const saved = replay.get(request)
    if (saved) {
      if (body !== saved.body) fail(409, 'KEY_REUSED', '다른 요청에 사용된 번호입니다.')
      return structuredClone(saved.value) as T
    }
    const value = write()
    replay.set(request, { body, value: structuredClone(value) })
    return value
  }
  function make(owner: number, input: ReservationInput, previous?: Booking) {
    const room = space(input.resource_id)
    const booking: Booking = {
      ...input,
      ...asUtc(input),
      code: room.code,
      zone: room.zone,
      version: (previous?.version ?? 0) + 1,
      cancelled_at: null,
      status: 'upcoming',
      id: previous?.id ?? ++id,
    }
    if (previous) entries.find((e) => e.booking === previous)!.booking = booking
    else entries.push({ owner, booking })
    return booking
  }
  function block(input: Range & { resource_id: number; reason: string }) {
    const closure: Closure = { ...input, ...asUtc(input), id: ++id, code: space(input.resource_id).code }
    closures.push(closure)
    return closure
  }

  // The fixture contains only the floor and its equipment. Examples live for the life of this tab.
  const tomorrow = addDays(floor().today, 1)
  const sample = (start: number, duration: number) => payload({ date: tomorrow, start, duration })
  for (const [resource_id, start, duration] of [
    [2, 570, 120],
    [10, 600, 60],
    [14, 630, 90],
    [20, 600, 30],
    [23, 600, 60],
  ]) {
    make(100 + resource_id, {
      ...sample(start, duration),
      resource_id,
      party_size: resource_id === 23 ? 4 : 1,
    })
  }
  block({ ...sample(540, 240), resource_id: 7, reason: '의자 교체' })

  for (let offset = 2; offset < 14; offset++) {
    const date = addDays(floor().today, offset)
    const occupied = [
      [1 + (offset % 8), 540, 150],
      [13 + (offset % 4), 570, 150],
      [17 + (offset % 6), 600, 90],
      [23 + (offset % 2), 690, 90],
      [1 + ((offset + 3) % 8), 780, 120],
    ]
    for (const [resource_id, start, duration] of occupied) {
      make(100 + resource_id, {
        ...payload({ date, start, duration }),
        resource_id,
        party_size: resource_id >= 23 ? 4 : 1,
      })
    }
  }

  function check(range: Range) {
    const slot = slotFor(range)
    const valid = sanitizeSlot(floor(), slot)
    if (!valid || valid.date !== slot.date || valid.start !== slot.start || valid.duration !== slot.duration)
      fail(422, 'RANGE', '운영 시간 안에서 다시 선택해 주세요.')
  }
  function occupancy(range: Range, ignore?: number) {
    const busy = entries.filter(
      (e) => !e.booking.cancelled_at && e.booking.id !== ignore && overlaps(e.booking, range),
    )
    const closed = closures.filter((b) => !b.released && overlaps(b, range))
    return { busy, closed }
  }
  function checkVersion(version?: number) {
    if (version !== undefined && version !== floor().version)
      fail(409, 'FLOOR_CHANGED', '운영 설정이 변경되었습니다. 공간과 시간을 다시 확인해 주세요.')
  }
  function free(input: Range & { resource_id: number }, ignore?: number) {
    check(input)
    const { busy, closed } = occupancy(input, ignore)
    if (closed.some((b) => b.resource_id === input.resource_id))
      fail(409, 'RESOURCE_BLOCKED', '선택한 시간에 점검 중입니다.')
    if (busy.some((e) => e.booking.resource_id === input.resource_id))
      fail(409, 'RESOURCE_BUSY', '다른 회원이 먼저 예약했습니다. 다른 공간을 선택해 주세요.')
    if (busy.some((e) => e.owner === actor().id))
      fail(409, 'MEMBER_BUSY', '이미 같은 시간에 예약한 공간이 있습니다.')
  }
  function simulateConflict(input: ReservationInput) {
    requireRole('member')
    free(input)
    make(999, input)
  }

  const gateway: typeof httpApi = {
    async session() {
      return current
    },
    async login(credentials) {
      const selected =
        'profile' in credentials ? accounts.find((a) => a.email.split('@')[0] === credentials.profile) : null
      if (!selected) fail(422, 'PROFILE', '체험용 계정을 선택해 주세요.')
      current = selected
      return selected
    },
    async logout() {
      current = null
    },
    async floor() {
      actor()
      return floor()
    },
    async availability(range, editing): Promise<Availability> {
      const user = actor()
      if (editing) editable(owned(editing))
      check(range)
      const { busy, closed } = occupancy(range, editing)
      const own = busy.filter((e) => e.owner === user.id).map((e) => e.booking)
      function firstConflict(id: number) {
        if (user.role !== 'operator') return undefined
        const first = [...busy.map((e) => e.booking), ...closed]
          .filter((item) => item.resource_id === id)
          .sort((a, b) => time(a.starts_at) - time(b.starts_at))[0]
        if (!first) return undefined
        const start = Math.max(time(range.starts_at), time(first.starts_at))
        return {
          kind: 'party_size' in first ? ('booking' as const) : ('block' as const),
          starts_at: new Date(start).toISOString(),
          ends_at: new Date(start + 1800000).toISOString(),
        }
      }
      const items: Availability['items'] = floor().resources.map((s) => ({
        first_conflict: firstConflict(s.id),
        resource_id: s.id,
        status: own.some((b) => b.resource_id === s.id)
          ? 'mine'
          : closed.some((b) => b.resource_id === s.id)
            ? 'blocked'
            : busy.some((e) => e.booking.resource_id === s.id)
              ? 'taken'
              : 'available',
      }))
      return {
        items,
        checked_at: now(),
        available_count: items.filter((i) => i.status === 'available').length,
        my_booking_ids: own.map((b) => b.id),
      }
    },
    async bookings(page, status) {
      const user = actor()
      const byDate = entries
        .filter((e) => e.owner === user.id)
        .map(({ booking: b }) => ({
          ...b,
          code: configuration.resource(b.resource_id).code,
          status: bookingState(b),
        }))
        .filter((b) => !status || status === b.status)
        .sort((a, b) => {
          const next = (s: BookingState) => Number(s === 'active' || s === 'upcoming')
          return (
            next(b.status) - next(a.status) ||
            (time(a.starts_at) - time(b.starts_at)) * (next(a.status) ? 1 : -1) ||
            b.id - a.id
          )
        })
      return {
        data: byDate.slice((page - 1) * 24, page * 24),
        meta: {
          current_page: page,
          last_page: Math.max(1, Math.ceil(byDate.length / 24)),
          total: byDate.length,
        },
      }
    },
    async book(input, existing, key) {
      const owner = requireRole('member')
      return once(key, ['book', input, existing], () => {
        checkVersion(input.floor_version)
        const old = existing ? editable(existing) : undefined
        const room = space(input.resource_id)
        if (input.party_size > room.capacity || input.party_size < 1)
          fail(422, 'CAPACITY', '공간의 정원을 확인해 주세요.')
        free(input, old?.id)
        return make(owner, input, old)
      })
    },
    async cancel(previous, key) {
      return once(key, ['cancel', previous], () => {
        const old = editable(previous)
        const changed: Booking = {
          ...old,
          status: 'cancelled',
          cancelled_at: now(),
          version: old.version + 1,
        }
        entries.find((e) => e.booking === old)!.booking = changed
        return changed
      })
    },
    async settings() {
      requireRole('operator')
      return configuration.settings()
    },
    async preview(patch) {
      requireRole('operator')
      return configuration.assess(patch).review
    },
    async configure(patch, key) {
      requireRole('operator')
      return once(key, ['configure', patch], () => configuration.apply(patch, actor().name))
    },
    async stats(from, to, zone) {
      requireRole('operator')
      return configuration.stats(from, to, zone)
    },
    async operations(date, _signal, zone) {
      requireRole('operator')
      const sameDate = (range: Range & { resource_id: number }) =>
        seoul(range.starts_at).date === date &&
        (!zone || configuration.resource(range.resource_id).zone === zone)
      const bookings = entries
        .map((e) => e.booking)
        .filter((b) => !b.cancelled_at && sameDate(b))
        .map((b) => ({ ...b, code: configuration.resource(b.resource_id).code, status: bookingState(b) }))
        .sort((a, b) => time(a.starts_at) - time(b.starts_at))
      const blocks = closures
        .filter((b) => sameDate(b) && !b.released)
        .map((b) => ({ ...b, code: configuration.resource(b.resource_id).code }))
      return { date, bookings, blocks, stats: configuration.stats(date, date, zone).total }
    },
    async block(input, key) {
      requireRole('operator')
      return once(key, ['block', input], () => {
        checkVersion(input.floor_version)
        free(input)
        return block(input)
      })
    },
    async release(blockId, key) {
      requireRole('operator')
      return once(key, ['release', blockId], () => {
        const closure = closures.find((b) => b.id === blockId)
        if (!closure || closure.released || time(closure.ends_at) <= Date.now())
          fail(409, 'ALREADY_RELEASED', '이미 끝난 점검입니다.')
        closure.released = Math.ceil(Date.now() / 1800000) * 1800000
        return { available_from: new Date(closure.released).toISOString() }
      })
    },
  }
  return { gateway, simulateConflict }
}
