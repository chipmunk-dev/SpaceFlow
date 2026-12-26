import { describe, expect, it } from 'vitest'
import { addDays, recommendationReason, sanitizeSlot, schedule, type DayHours, type Floor } from './domain'
import {
  box,
  editOf,
  hoursAt,
  invalidHours,
  layoutErrors,
  nextYear,
  patchOf,
  sameSpace,
  totalOf,
  weekStart,
  type ManagedSpace,
  type Settings,
} from './management'
import lounge from './demo/lounge.json'
import fixed from './demo/fixed.json'

const today = '2027-01-11'
const spaces = lounge.resources.map((s) => ({ ...s, active: true })) as ManagedSpace[]
const settings: Settings = {
  version: 1,
  today,
  resources: spaces,
  opening_hours: lounge.opening_hours,
  upcoming_hours: [],
  history: [],
  fixed,
}
const floor: Floor = { ...lounge, today, now: '2027-01-11T01:00:00Z', resources: spaces }
const b03 = spaces[10]

describe('floor plan editing', () => {
  it('checks the entire initial layout including furniture and permanent fixtures', () => {
    expect(spaces).toHaveLength(24)
    expect(layoutErrors(floor, spaces, fixed).size).toBe(0)
    expect(box(spaces[22])).toMatchObject({ width: 4040, depth: 3420 })
  })
  it.each([
    [0, -800, -500, 1600, 1670],
    [90, -1170, -800, 1670, 1600],
    [180, -800, -1170, 1600, 1670],
    [270, -500, -800, 1670, 1600],
  ])('rotates the clearance of the desk and its chair at %i degrees', (rotation, x, z, width, depth) => {
    expect(box({ ...b03, rotation })).toEqual({
      label: b03.code,
      x: b03.x_mm + x,
      z: b03.z_mm + z,
      width,
      depth,
    })
  })
  it('marks both overlapping seats, including one that is out of service', () => {
    const b04 = { ...spaces[11], active: false, x_mm: b03.x_mm + 1600 }
    expect(layoutErrors(floor, [b03, b04], []).size).toBe(0)
    const errors = layoutErrors(floor, [b03, { ...b04, x_mm: b04.x_mm - 1 }], [])
    expect(errors.size).toBe(2)
    expect(errors.get(11)).toContain('B03 · B04')
    expect(errors.get(12)).toBe(errors.get(11))
  })
  it('detects the door, plant, wall, duplicate and malformed codes', () => {
    for (const [x_mm, z_mm, detail] of [
      [5550, 10200, '출입구'],
      [7500, 2600, '화분'],
      [7500, 5500, '칸막이'],
      [650, 1700, '벽'],
    ] as const) {
      expect(layoutErrors(floor, [{ ...b03, x_mm, z_mm }], fixed).get(11)).toContain(detail)
    }
    expect(layoutErrors(floor, [b03, { ...spaces[11], code: 'B03' }], fixed).size).toBe(2)
    expect(layoutErrors(floor, [{ ...b03, code: 'a-12' }], fixed).get(11)).toContain('대문자')
  })
  it('submits only edited resources, without server-owned attributes or unchanged hours', () => {
    const rows = spaces.map((s) => (s.id === 11 ? { ...s, x_mm: s.x_mm + 50 } : s))
    expect(patchOf(settings, rows, today, settings.opening_hours)).toEqual({
      version: 1,
      resources: [editOf(rows[10])],
      opening_hours: [],
    })
    expect(editOf(rows[10])).not.toHaveProperty('zone')
    expect(editOf(rows[10])).not.toHaveProperty('kind')
    expect(sameSpace(b03, { ...b03, features: [...b03.features].reverse() })).toBe(true)
  })
  it('explains alternatives with actual common amenities only', () => {
    expect(recommendationReason(b03, spaces[11])).toBe('같은 창가 · 전원 있음')
    expect(recommendationReason(b03, { ...spaces[11], features: [] })).toBe('같은 창가')
    expect(recommendationReason(b03, spaces[0])).toBe('조용한 구역 · 전원 있음')
  })
})
describe('effective opening hours and reports', () => {
  const tue: DayHours = { weekday: 2, opens: '08:30:00', closes: '19:00:00', closed: 0 }
  it('resolves the latest applicable version independently for each weekday', () => {
    const first = { ...tue, effective_on: '2027-01-12' }
    const next = { ...tue, effective_on: '2027-01-19', closed: 1 }
    const state = { ...settings, upcoming_hours: [next, first] }
    expect(hoursAt(state, today)).toEqual(state.opening_hours)
    expect(hoursAt(state, '2027-01-12')[1]).toEqual(tue)
    expect(hoursAt(state, '2027-01-18')[1]).toEqual(tue)
    expect(hoursAt(state, '2027-01-19')[1].closed).toBe(1)
    expect(hoursAt(state, '2027-01-19')[0]).toEqual(state.opening_hours[0])
    const after = hoursAt(state, '2027-01-20')
    after[1].closed = 0
    expect(patchOf(state, state.resources, '2027-01-20', after)).toEqual({
      version: 1,
      resources: [],
      opening_hours: [tue],
      effective_on: '2027-01-20',
    })
  })
  it('prioritises the actual calendar, then picks the next open day', () => {
    const tomorrow = addDays(today, 1)
    const following = addDays(tomorrow, 1)
    const custom = {
      ...floor,
      calendar: { [tomorrow]: { ...tue, closed: 1 }, [following]: { ...tue, weekday: 3 } },
    }
    expect(schedule(custom, tomorrow).times).toEqual([])
    expect(schedule(custom, following).times[0]).toBe(510)
    expect(sanitizeSlot(custom, { date: tomorrow, start: 600, duration: 60 })?.date).toBe(following)
  })
  it('keeps half-hour resolution and one-day windows', () => {
    expect(invalidHours(tue)).toBe(false)
    expect(invalidHours({ ...tue, opens: '08:15:00' })).toBe(true)
    expect(invalidHours({ ...tue, closes: '24:00:00' })).toBe(true)
    expect(invalidHours({ ...tue, closes: tue.opens })).toBe(true)
    expect(invalidHours({ ...tue, opens: '22:00:00' })).toBe(true)
  })
  it('uses a Monday week across year boundaries', () => {
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(weekStart('2027-01-04')).toBe('2027-01-04')
    expect(nextYear(today)).toBe('2028-01-11')
    expect(nextYear('2028-02-29')).toBe('2029-03-01')
  })
  it('computes weighted rates, including calendar days with no capacity', () => {
    const closed = { capacity: 0, reserved: 0, blocked: 0, rate: null }
    expect(totalOf([closed])).toEqual(closed)
    expect(
      totalOf([
        { capacity: 4, reserved: 4, blocked: 2, rate: 100 },
        { capacity: 36, reserved: 0, blocked: 0, rate: 0 },
        closed,
      ]),
    ).toEqual({ capacity: 40, reserved: 4, blocked: 2, rate: 10 })
  })
})
