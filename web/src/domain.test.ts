import { describe, it, expect } from 'vitest'
import {
  addDays,
  alternatives,
  availableFor,
  clock,
  dateText,
  distanceInMeters,
  hoursText,
  lengthText,
  payload,
  sanitizeSlot,
  schedule,
  seoul,
  slotFor,
  type Floor,
  type Space,
  type Status,
} from './domain'

const monday = '2027-01-11'
const floor: Floor = {
  id: 1,
  name: '성수 라운지',
  level: '1F',
  width_mm: 18000,
  depth_mm: 12000,
  now: '2027-01-11T01:00:00Z',
  today: monday,
  timezone: 'Asia/Seoul',
  days: 14,
  step_minutes: 30,
  max_slots: 8,
  resources: [],
  opening_hours: Array.from({ length: 7 }, (_, i) => ({
    weekday: i + 1,
    opens: '09:00:00',
    closes: '22:00:00',
    closed: 0,
  })),
}
const tomorrow = addDays(monday, 1)
const b03: Space = {
  id: 11,
  code: 'B03',
  kind: 'desk',
  zone: 'B',
  capacity: 1,
  features: ['power', 'window'],
  width_mm: 1400,
  depth_mm: 700,
  x_mm: 5625,
  z_mm: 1700,
  rotation: 0,
}

describe('Seoul reservations', () => {
  it('converts UTC across a day and year boundary independently of the device timezone', () => {
    expect(seoul('2026-12-31T15:00:00Z')).toEqual({ date: '2027-01-01', minutes: 0 })
    expect(dateText('2027-01-01')).toBe('1월 1일 (금)')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
  it('round trips a half-open one hour booking', () => {
    const slot = { date: tomorrow, start: 600, duration: 60 }
    expect(payload(slot)).toEqual({
      starts_at: '2027-01-12T10:00:00+09:00',
      ends_at: '2027-01-12T11:00:00+09:00',
    })
    expect(slotFor({ starts_at: '2027-01-12T01:00:00Z', ends_at: '2027-01-12T02:00:00Z' })).toEqual(slot)
    expect(hoursText(slot)).toBe('10:00 – 11:00')
    expect(clock(570)).toBe('09:30')
    expect(lengthText(90)).toBe('1시간 30분')
  })
  it('starts strictly after the server time, including at exactly 10:00', () => {
    expect(schedule(floor, monday).times[0]).toBe(630)
    expect(schedule({ ...floor, now: '2027-01-11T00:59:59Z' }, monday).times[0]).toBe(600)
    expect(schedule({ ...floor, now: '2027-01-11T12:30:00Z' }, monday).times).toEqual([])
    expect(schedule(floor, tomorrow).times).toHaveLength(26)
    expect(schedule(floor, tomorrow).times.at(-1)).toBe(1290)
  })
  it('only enables 14 calendar dates starting today', () => {
    expect(schedule(floor, addDays(monday, -1)).times).toEqual([])
    expect(schedule(floor, addDays(monday, 13)).times).toHaveLength(26)
    expect(schedule(floor, addDays(monday, 14)).times).toEqual([])
  })
  it('respects opening, closing, maximum duration and minimum step', () => {
    expect(sanitizeSlot(floor, { date: tomorrow, start: 1290, duration: 90 })?.duration).toBe(30)
    expect(sanitizeSlot(floor, { date: tomorrow, start: 540, duration: 300 })?.duration).toBe(240)
    expect(sanitizeSlot(floor, { date: tomorrow, start: 540, duration: 15 })?.duration).toBe(30)
    expect(sanitizeSlot(floor, { date: tomorrow, start: 180, duration: 30 })?.start).toBe(540)
  })
  it('skips closed days and handles an entirely closed floor', () => {
    const closed = { ...floor, opening_hours: floor.opening_hours.map((h) => ({ ...h, closed: 1 })) }
    expect(sanitizeSlot(closed, { date: tomorrow, start: 600, duration: 60 })).toBeNull()
    const next = { ...floor, opening_hours: floor.opening_hours.slice(1) }
    expect(sanitizeSlot(next, { date: monday, start: 600, duration: 60 })?.date).toBe(tomorrow)
  })
})

describe('space selection', () => {
  it('applies zone, capacity and all required amenities together', () => {
    expect(availableFor(b03, 'all', 1, ['power', 'window'])).toBe(true)
    expect(availableFor(b03, 'A', 1, [])).toBe(false)
    expect(availableFor(b03, 'all', 2, [])).toBe(false)
    expect(availableFor(b03, 'B', 1, ['window', 'monitor'])).toBe(false)
  })
  it('suggests B04 first if B02 and B03 are occupied, excluding maintenance and rooms', () => {
    const desks: Space[] = Array.from({ length: 8 }, (_, i) => ({
      ...b03,
      id: i + 9,
      code: 'B0' + (i + 1),
      x_mm: 1125 + i * 2250,
    }))
    const places: Space[] = [...desks, { ...b03, kind: 'room', id: 23, code: 'M01', zone: 'M', capacity: 4 }]
    const status = new Map<number, Status>(places.map((s) => [s.id, 'available']))
    status.set(10, 'taken')
    status.set(11, 'taken')
    status.set(13, 'blocked')
    status.set(14, 'mine')
    const results = alternatives(b03, places, status)
    expect(results.map((s) => s.code)).toEqual(['B04', 'B01', 'B07'])
    expect(distanceInMeters(results[0], b03)).toBe(2.25)
    expect(alternatives(b03, places, new Map())).toEqual([])
  })
  it('breaks ties by code, independent of query order', () => {
    const a = { ...b03, id: 2, code: 'B02', x_mm: 3375 }
    const b = { ...b03, id: 4, code: 'B04', x_mm: 7875 }
    const statuses = new Map<number, Status>([
      [4, 'available'],
      [2, 'available'],
    ])
    expect(alternatives(b03, [b, a], statuses)).toEqual([a, b])
  })
})
