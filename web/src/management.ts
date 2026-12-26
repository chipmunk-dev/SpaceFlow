import {
  addDays,
  features,
  fromTime,
  type DayHours,
  type Floor,
  type Overview,
  type Range,
  type Space,
  type Zone,
} from './domain'

export type ManagedSpace = Space & { active: boolean }
export type Obstacle = { x: number; z: number; width: number; depth: number; label: string }
export type FutureHours = DayHours & { effective_on: string }
type Snapshot = { resources: SpaceEdit[]; opening_hours: DayHours[] }
export type ChangeLog = {
  before: Snapshot
  after: Snapshot
  version: number
  operator: string
  at: string
  codes: string[]
  weekdays: number[]
  effective_on: string | null
}
export type Settings = {
  version: number
  today: string
  resources: ManagedSpace[]
  opening_hours: DayHours[]
  upcoming_hours: FutureHours[]
  fixed: Obstacle[]
  history: ChangeLog[]
}
export type SpaceEdit = Omit<ManagedSpace, 'kind' | 'zone' | 'width_mm' | 'depth_mm'>
export type FloorPatch = {
  version: number
  resources: SpaceEdit[]
  opening_hours: DayHours[]
  effective_on?: string
}
export type Impact = Range & {
  kind: 'booking' | 'block'
  id: number
  resource_id: number
  code: string
  reason: string
  blocking: boolean
}
export type Review = {
  changed_spaces: number
  changed_days: number
  effective_on: string | null
  affected_count: number
  blocking_count: number
  impacts: Impact[]
}
export type SavedFloor = Review & { version: number }
export type Totals = Overview['stats']
export type DayReport = Totals & { date: string }
export type Report = { from: string; to: string; zone: Zone | null; days: DayReport[]; total: Totals }
export const weekdays = ['월', '화', '수', '목', '금', '토', '일']
export const dayIndex = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay() || 7
export const nextYear = (date: string) => {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCFullYear(d.getUTCFullYear() + 1)
  return d.toISOString().slice(0, 10)
}
export const weekStart = (date: string) => addDays(date, 1 - dayIndex(date))
export const timeOnly = (time: string) => time.slice(0, 5)
export const sameHours = (a: DayHours, b: DayHours) =>
  a.closed === b.closed && a.opens === b.opens && a.closes === b.closes
export const weekdaysText = (row: DayHours) =>
  row.closed ? '휴무' : timeOnly(row.opens) + ' – ' + timeOnly(row.closes)

export function hoursAt(
  settings: Pick<Settings, 'opening_hours' | 'upcoming_hours'>,
  date: string,
): DayHours[] {
  const result = settings.opening_hours.map((h) => ({ ...h }))
  const active = new Map<number, string>()
  for (const { effective_on, ...row } of settings.upcoming_hours) {
    if (effective_on <= date && (active.get(row.weekday) ?? '') <= effective_on) {
      result[row.weekday - 1] = row
      active.set(row.weekday, effective_on)
    }
  }
  return result
}

export function editOf(s: ManagedSpace): SpaceEdit {
  const { id, code, capacity, rotation, x_mm, z_mm, active, features } = s
  return { id, code, capacity, rotation, x_mm, z_mm, active, features }
}

export function sameSpace(a: ManagedSpace, b: ManagedSpace) {
  return (
    a.code === b.code &&
    a.capacity === b.capacity &&
    a.rotation === b.rotation &&
    a.x_mm === b.x_mm &&
    a.z_mm === b.z_mm &&
    a.active === b.active &&
    a.features.length === b.features.length &&
    a.features.every((f) => b.features.includes(f))
  )
}

export function patchOf(
  settings: Settings,
  resources: ManagedSpace[],
  date: string,
  hours: DayHours[],
): FloorPatch {
  const original = hoursAt(settings, date)
  const changes = hours.filter((row) => !sameHours(row, original[row.weekday - 1]))
  return {
    version: settings.version,
    resources: resources.filter((s, i) => !sameSpace(s, settings.resources[i])).map(editOf),
    opening_hours: changes,
    ...(changes.length ? { effective_on: date } : {}),
  }
}

export function box(s: ManagedSpace): Obstacle {
  const desk = s.kind === 'desk'
  const half = s.width_mm / 2 + (desk ? 100 : 0)
  const front = s.depth_mm / 2 + (desk ? 150 : 0)
  const back = s.depth_mm / 2 + (desk ? 820 : 0)
  const [left, top, right, bottom] =
    s.rotation === 90
      ? [-back, -half, front, half]
      : s.rotation === 180
        ? [-half, -back, half, front]
        : s.rotation === 270
          ? [-front, -half, back, half]
          : [-half, -front, half, back]
  return { label: s.code, x: s.x_mm + left, z: s.z_mm + top, width: right - left, depth: bottom - top }
}

export function overlaps(a: Obstacle, b: Obstacle) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.z < b.z + b.depth && b.z < a.z + a.depth
}

export function layoutErrors(
  floor: Pick<Floor, 'width_mm' | 'depth_mm'>,
  spaces: ManagedSpace[],
  fixed: Obstacle[],
) {
  const result = new Map<number, string>()
  const placed: { id: number; rect: Obstacle }[] = []
  const codes = new Map<string, number>()
  for (const space of spaces) {
    const r = box(space)
    const code = space.code
    if (!/^[A-Z][A-Z0-9-]{0,7}$/.test(code))
      result.set(space.id, '코드는 영문 대문자로 시작해 대문자, 숫자, 하이픈을 8자까지 입력할 수 있어요.')
    const old = codes.get(code)
    if (old !== undefined) {
      result.set(old, code + ' 코드를 다른 곳에서도 사용 중입니다.')
      result.set(space.id, code + ' 코드를 다른 곳에서도 사용 중입니다.')
    }
    codes.set(code, space.id)
    if (
      !Number.isInteger(space.x_mm) ||
      !Number.isInteger(space.z_mm) ||
      r.x < 100 ||
      r.z < 100 ||
      r.x + r.width > floor.width_mm - 100 ||
      r.z + r.depth > floor.depth_mm - 100
    )
      result.set(space.id, code + '의 배치가 벽을 벗어납니다. 의자 공간도 확인해 주세요.')
    const obstruction = fixed.find((b) => overlaps(r, b))
    if (obstruction) result.set(space.id, code + ' 배치가 ' + obstruction.label + ' 영역과 겹칩니다.')
    for (const other of placed) {
      if (!overlaps(other.rect, r)) continue
      const error = other.rect.label + ' · ' + code + ' 배치가 겹칩니다. 의자 공간도 확인해 주세요.'
      result.set(other.id, error)
      result.set(space.id, error)
    }
    placed.push({ id: space.id, rect: r })
  }
  return result
}

export function invalidHours(row: DayHours) {
  return (
    ![row.opens, row.closes].every((t) => /^(?:[01]\d|2[0-3]):(?:00|30):00$/.test(t)) ||
    fromTime(row.opens) >= fromTime(row.closes)
  )
}

export const reservedRate = (reserved: number, capacity: number) =>
  capacity > 0 ? Math.round((reserved * 1000) / capacity) / 10 : null
export function totalOf(days: Totals[]): Totals {
  const reserved = days.reduce((n, d) => n + d.reserved, 0)
  const capacity = days.reduce((n, d) => n + d.capacity, 0)
  const blocked = days.reduce((n, d) => n + d.blocked, 0)
  return { reserved, capacity, blocked, rate: reservedRate(reserved, capacity) }
}

export function describeChange(old: SpaceEdit, newer: SpaceEdit) {
  const result = []
  if (newer.code !== old.code) result.push('코드 ' + old.code + ' → ' + newer.code)
  if (newer.x_mm !== old.x_mm || newer.z_mm !== old.z_mm)
    result.push('위치 (' + old.x_mm + ', ' + old.z_mm + ') → (' + newer.x_mm + ', ' + newer.z_mm + ') mm')
  if (newer.rotation !== old.rotation) result.push('회전 ' + old.rotation + '° → ' + newer.rotation + '°')
  if (newer.capacity !== old.capacity) result.push('정원 ' + old.capacity + '명 → ' + newer.capacity + '명')
  if (newer.active !== old.active) result.push(newer.active ? '예약 재개' : '예약 중지')
  const added = newer.features.filter((f) => !old.features.includes(f))
  const removed = old.features.filter((f) => !newer.features.includes(f))
  if (added.length) result.push(added.map((f) => features[f]).join(', ') + ' 추가')
  if (removed.length) result.push(removed.map((f) => features[f]).join(', ') + ' 해제')
  return result.join(' · ')
}
