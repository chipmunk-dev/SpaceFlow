import type { FloorPatch, Report, Review, SavedFloor, Settings } from './management'
import { ApiError } from './ApiError'
import type {
  Availability,
  Block,
  Booking,
  BookingPage,
  BookingState,
  Floor,
  Member,
  Overview,
  Range,
  ReservationInput,
  Zone,
} from './domain'

type Envelope<T> = { data: T }
type ErrorPayload = { review?: Review; code?: string; message?: string; errors?: Record<string, string[]> }

let sessionEnded = () => {}
export function onSessionEnd(callback: () => void) {
  sessionEnded = callback
}

function csrf() {
  const cookie = document.cookie.split('; ').find((x) => x.startsWith('XSRF-TOKEN='))
  return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : ''
}

async function http<T>(
  url: string,
  method = 'GET',
  body?: object,
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' })
  if (body) headers.set('Content-Type', 'application/json')
  if (method !== 'GET') headers.set('X-XSRF-TOKEN', csrf())
  if (key) headers.set('Idempotency-Key', key)
  let result: Response
  try {
    result = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers,
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      body: body && JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'OFFLINE', '서버에 연결할 수 없습니다. 연결 상태를 확인해 주세요.')
  }
  if (result.status === 204) return undefined as T
  const data = (await result.json().catch(() => null)) as ErrorPayload | null
  if (result.ok && data) return data as T
  if (result.status === 401 || result.status === 419) {
    sessionEnded()
    throw new ApiError(result.status, 'EXPIRED', '로그인 시간이 지났습니다. 다시 로그인해 주세요.')
  }
  const validation = Object.values(data?.errors ?? {}).flat()[0]
  const messages: Record<number, string> = {
    403: '이 계정으로 사용할 수 없는 기능입니다.',
    404: '해당 항목을 찾을 수 없습니다.',
    429: '요청이 많습니다. 잠시 뒤 다시 시도해 주세요.',
  }
  const message = validation ?? messages[result.status] ?? (data?.code ? data.message : null)
  throw new ApiError(
    result.status,
    data?.code ?? 'ERROR',
    message || '요청을 완료하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    data?.review,
  )
}

const query = (params: object) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined)).toString()
const read = async <T>(endpoint: string, signal?: AbortSignal) =>
  (await http<Envelope<T>>('/api/v1/' + endpoint, 'GET', undefined, undefined, signal)).data
const write = async <T>(endpoint: string, method: string, body: object | undefined, key: string) =>
  (await http<Envelope<T>>('/api/v1/' + endpoint, method, body, key)).data

export const httpApi = {
  session: (signal?: AbortSignal) => read<Member | null>('session', signal),
  async login(credentials: { email: string; password: string } | { profile: string }) {
    await http('/sanctum/csrf-cookie')
    return (await http<Envelope<Member>>('/login', 'POST', credentials)).data
  },
  logout: () => http<void>('/logout', 'POST'),
  floor: (signal?: AbortSignal) => read<Floor>('floors/1', signal),
  availability: (range: Range, editing: number | undefined, signal?: AbortSignal) =>
    read<Availability>('availability?' + query({ ...range, floor_id: 1, editing_id: editing }), signal),
  bookings: (page: number, status?: BookingState, signal?: AbortSignal) =>
    http<BookingPage>('/api/v1/me/bookings?' + query({ page, status }), 'GET', undefined, undefined, signal),
  book: (input: ReservationInput, existing: Booking | null, key: string) =>
    existing
      ? write<Booking>('bookings/' + existing.id, 'PATCH', { ...input, version: existing.version }, key)
      : write<Booking>('bookings', 'POST', input, key),
  cancel: (booking: Booking, key: string) =>
    write<Booking>('bookings/' + booking.id + '?version=' + booking.version, 'DELETE', undefined, key),
  operations: (date: string, signal?: AbortSignal, zone?: Zone) =>
    read<Overview>('admin/bookings?' + query({ date, zone }), signal),
  settings: (signal?: AbortSignal) => read<Settings>('admin/floors/1', signal),
  preview: async (patch: FloorPatch) =>
    (await http<Envelope<Review>>('/api/v1/admin/floors/1/preview', 'POST', patch)).data,
  configure: (patch: FloorPatch, key: string) => write<SavedFloor>('admin/floors/1', 'PATCH', patch, key),
  stats: (from: string, to: string, zone?: Zone, signal?: AbortSignal) =>
    read<Report>('admin/stats?' + query({ from, to, zone }), signal),
  block: (input: Range & { resource_id: number; reason: string; floor_version?: number }, key: string) =>
    write<Block>('admin/blocks', 'POST', input, key),
  release: (id: number, key: string) =>
    write<{ available_from: string }>('admin/blocks/' + id, 'DELETE', undefined, key),
}
