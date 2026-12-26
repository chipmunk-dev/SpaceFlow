import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { createDemo } from './gateway'
import { payload, schedule } from '../domain'
import { editOf, type FloorPatch, type Settings, type SpaceEdit } from '../management'

const monday = '2027-01-11'
const tomorrow = '2027-01-12'
const asMember = { profile: 'minji' }
const operator = { profile: 'seoyeon' }
const range = payload({ date: tomorrow, start: 600, duration: 60 })
const patch = (settings: Settings, id: number, change: Partial<SpaceEdit>): FloorPatch => ({
  version: settings.version,
  resources: [{ ...editOf(settings.resources.find((s) => s.id === id)!), ...change }],
  opening_hours: [],
})
const hours = (version: number, effective_on = tomorrow, closed = 0): FloorPatch => ({
  version,
  effective_on,
  resources: [],
  opening_hours: [{ weekday: 2, opens: '08:30:00', closes: '20:00:00', closed }],
})

describe('operator simulation, in memory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-11T10:00:00+09:00'))
  })
  afterEach(() => vi.useRealTimers())
  const start = async () => {
    const { gateway: api } = createDemo()
    await api.login(operator)
    const settings = await api.settings()
    return { api, settings }
  }
  it('shows only the operator which half hour first conflicts with maintenance', async () => {
    const { api } = await start()
    const snapshot = await api.availability(range, undefined)
    expect(snapshot.items.find((s) => s.resource_id === 14)?.first_conflict).toMatchObject({
      kind: 'booking',
      starts_at: '2027-01-12T01:30:00.000Z',
    })
    expect(snapshot.items.find((s) => s.resource_id === 7)?.first_conflict).toMatchObject({
      kind: 'block',
      starts_at: '2027-01-12T01:00:00.000Z',
    })
    await api.login(asMember)
    expect((await api.availability(range, undefined)).items.every((s) => !s.first_conflict)).toBe(true)
  })
  it('keeps settings and analytics restricted to the operator', async () => {
    const { gateway: api } = createDemo()
    await expect(api.settings()).rejects.toMatchObject({ status: 401 })
    await api.login(asMember)
    await expect(api.settings()).rejects.toMatchObject({ status: 403 })
    await expect(api.preview(hours(1))).rejects.toMatchObject({ status: 403 })
    await expect(api.configure(hours(1), 'key')).rejects.toMatchObject({ status: 403 })
    await expect(api.stats(monday, tomorrow)).rejects.toMatchObject({ status: 403 })
  })
  it('leaves reservations untouched after a rejected reduction, closure or deactivation', async () => {
    const { api, settings } = await start()
    const before = await api.operations(tomorrow)
    for (const change of [
      patch(settings, 23, { capacity: 3 }),
      patch(settings, 7, { active: false }),
      hours(1, tomorrow, 1),
    ]) {
      const review = await api.preview(change)
      expect(review.blocking_count).toBeGreaterThan(0)
      expect(review.impacts[0].blocking).toBe(true)
      await expect(api.configure(change, 'blocked')).rejects.toMatchObject({
        status: 409,
        code: 'FLOOR_CONFLICT',
        review,
      })
    }
    expect(await api.settings()).toEqual(settings)
    expect(await api.operations(tomorrow)).toEqual(before)
  })
  it('reviews and saves one atomic batch, and handles replay and stale writes', async () => {
    const { api, settings } = await start()
    const edit = {
      ...hours(1),
      resources: [
        ...patch(settings, 11, { code: 'B03-X', x_mm: 5675 }).resources,
        ...patch(settings, 23, { capacity: 5 }).resources,
      ],
    }
    const result = await api.preview(edit)
    expect(result).toMatchObject({ changed_spaces: 2, changed_days: 1, blocking_count: 0 })
    expect(result.affected_count).toBeGreaterThan(0)
    expect((await api.settings()).version).toBe(1)
    const saved = await api.configure(edit, 'replay')
    expect(saved).toMatchObject({ ...result, version: 2 })
    expect(await api.configure(edit, 'replay')).toEqual(saved)
    await expect(api.configure(hours(1), 'replay')).rejects.toMatchObject({ code: 'KEY_REUSED' })
    await expect(api.configure(edit, 'old')).rejects.toMatchObject({ code: 'STALE_VERSION' })
    expect((await api.settings()).history).toMatchObject([
      { version: 2, operator: '박서연', weekdays: [2], codes: ['B03-X', 'M01'] },
    ])
    await api.logout()
    await api.login(asMember)
    const updated = await api.floor()
    expect(updated.resources.find((s) => s.id === 11)).toMatchObject({ code: 'B03-X', x_mm: 5675 })
    expect(updated.resources.find((s) => s.id === 23)?.capacity).toBe(5)
    expect(schedule(updated, tomorrow).times[0]).toBe(510)
    expect(schedule(updated, tomorrow).close).toBe(1200)
    expect(schedule(updated, monday).close).toBe(1320)
    await expect(
      api.book(
        { ...payload({ date: tomorrow, start: 1200, duration: 30 }), resource_id: 11, party_size: 1 },
        null,
        'late',
      ),
    ).rejects.toMatchObject({ status: 422 })
    await expect(api.book({ ...range, resource_id: 11, party_size: 1 }, null, 'new')).resolves.toMatchObject({
      code: 'B03-X',
    })
    expect((await start()).settings).toEqual(settings)
  })
  it('requires a fresh booking preview when an operator changed the selected floor', async () => {
    const { api, settings } = await start()
    await api.configure(patch(settings, 11, { x_mm: 5675 }), 'change')
    await expect(
      api.block({ ...range, resource_id: 11, reason: '시설 점검', floor_version: 1 }, 'block'),
    ).rejects.toMatchObject({ code: 'FLOOR_CHANGED' })
    await api.login(asMember)
    const input = { ...range, resource_id: 11, party_size: 1 }
    await expect(api.book({ ...input, floor_version: 1 }, null, 'stale')).rejects.toMatchObject({
      code: 'FLOOR_CHANGED',
    })
    await expect(api.book({ ...input, floor_version: 2 }, null, 'ok')).resolves.toMatchObject({ code: 'B03' })
  })
  it('checks again if a new reservation appeared since the preview', async () => {
    const { api, settings } = await start()
    const proposal = patch(settings, 11, { active: false })
    expect((await api.preview(proposal)).blocking_count).toBe(0)
    await api.login(asMember)
    const mine = await api.book({ ...range, resource_id: 11, party_size: 1 }, null, 'b03')
    await api.login(operator)
    await expect(api.configure(proposal, 'stop')).rejects.toMatchObject({
      code: 'FLOOR_CONFLICT',
      review: { blocking_count: 1 },
    })
    expect((await api.operations(tomorrow)).bookings.map((b) => b.id)).toContain(mine.id)
    expect((await api.floor()).resources).toHaveLength(24)
  })
  it('does not let an operator relocate furniture while a reservation is in progress', async () => {
    const { api, settings } = await start()
    const proposal = patch(settings, 10, { x_mm: 3425 })
    expect((await api.preview(proposal)).blocking_count).toBe(0)
    vi.setSystemTime(new Date('2027-01-12T10:01:00+09:00'))
    await expect(api.configure(proposal, 'move')).rejects.toMatchObject({ code: 'FLOOR_CONFLICT' })
    vi.setSystemTime(new Date('2027-01-12T11:00:00+09:00'))
    expect((await api.preview(proposal)).blocking_count).toBe(0)
  })
  it('keeps the original capacity for completed intervals and filters reports by zone', async () => {
    const { api, settings } = await start()
    const before = (await api.stats('2027-01-10', tomorrow, 'B')).days
    expect(before.map((day) => day.capacity)).toEqual([208, 208, 208])
    vi.setSystemTime(new Date('2027-01-11T10:01:00+09:00'))
    await api.configure(patch(settings, 11, { active: false }), 'stop')
    expect((await api.floor()).resources).toHaveLength(23)
    const after = await api.stats('2027-01-10', tomorrow, 'B')
    expect(after.days.map((day) => day.capacity)).toEqual([208, 185, 182])
    expect(after.total).toMatchObject({ capacity: 575, reserved: 5, blocked: 0, rate: 0.9 })
    expect((await api.operations(tomorrow, undefined, 'B')).bookings).toHaveLength(2)
    await expect(api.stats(monday, '2027-02-11')).rejects.toMatchObject({ status: 422 })
    await expect(api.stats(tomorrow, monday)).rejects.toMatchObject({ status: 422 })
  })
  it('supersedes earlier weekly rules from their own date and handles an entirely closed day', async () => {
    const { api } = await start()
    await api.configure(hours(1, '2027-01-26', 1), 'future')
    await api.configure(hours(2), 'now')
    expect((await api.settings()).upcoming_hours.map((h) => h.effective_on)).toEqual([tomorrow, '2027-01-26'])
    expect((await api.stats('2027-01-19', '2027-01-19')).total.capacity).toBe(24 * 23)
    expect((await api.stats('2027-01-26', '2027-01-26')).total).toEqual({
      blocked: 0,
      reserved: 0,
      capacity: 0,
      rate: null,
    })
    vi.setSystemTime(new Date('2027-01-26T08:00:00+09:00'))
    const current = await api.settings()
    expect(current.opening_hours[1].closed).toBe(1)
    expect(current.upcoming_hours).toEqual([])
    expect(schedule(await api.floor(), '2027-01-26').times).toEqual([])
  })
  it('keeps membership, capacity and geometry rules aligned with the full stack', async () => {
    const { api, settings } = await start()
    for (const proposal of [
      patch(settings, 11, { capacity: 2 }),
      patch(settings, 24, { capacity: 7 }),
      patch(settings, 11, { x_mm: 7875 }),
      patch(settings, 11, { rotation: 45 }),
      hours(1, monday),
      hours(1, '2029-01-02'),
    ]) {
      await expect(api.preview(proposal)).rejects.toMatchObject({ status: 422 })
    }
    expect(await api.settings()).toEqual(settings)
  })
})
