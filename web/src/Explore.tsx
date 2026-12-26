import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  RefreshCw,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import { api, ApiError, simulateConflict } from './api'
import {
  addDays,
  alternatives,
  availableFor,
  dateText,
  distanceInMeters,
  hoursText,
  lengthText,
  payload,
  recommendationReason,
  sanitizeSlot,
  slotFor,
  statuses,
  zones,
  type Booking,
  type Floor,
  type Member,
  type Selection,
  type Slot,
  type Space,
  type Status,
} from './domain'
import { Amenities, Dialog, Problem } from './components'
import { DateTools } from './DateTools'
import { SpaceBoard } from './SpaceBoard'
import { useView } from './session'
import { retryWrite, useMobile, useRefresh } from './hooks'

import { SpaceArt } from './SpaceArt'

type Confirmation = {
  space: Space
  slot: Slot
  party: number
  key: string
  previous: Booking | null
  floorVersion?: number
}

function Summary({ slot, space, party }: Omit<Confirmation, 'key' | 'previous'>) {
  return (
    <div className="booking-summary">
      <b>
        {space.code}{' '}
        <span>
          {zones[space.zone]} · {party}인
        </span>
      </b>
      <p>
        <CalendarDays size={17} />
        {dateText(slot.date)}
      </p>
      <p>
        <Clock3 size={17} />
        {hoursText(slot)} <small>{lengthText(slot.duration)}</small>
      </p>
    </div>
  )
}

export function Explore({ member, floor }: { member: Member; floor: Floor }) {
  const operator = member.role === 'operator'
  const mobile = useMobile()
  const { choice, editing, mode, equipment, zone, set, go } = useView()
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState<Confirmation | null>(null)
  const [success, setSuccess] = useState<Confirmation | null>(null)
  const [reason, setReason] = useState('')
  const [issue, setIssue] = useState('')
  const refresh = useRefresh()
  const preferred: Selection = choice ?? {
    date: addDays(floor.today, 1),
    start: 600,
    duration: 60,
    space: 11,
    party: 1,
  }
  const time = sanitizeSlot(floor, preferred)
  const range = time ? payload(time) : null
  const availability = useQuery({
    queryKey: ['work', 'availability', member.id, floor.version, range, editing?.id],
    queryFn: ({ signal }) => api.availability(range!, editing?.id, signal),
    enabled: !!range,
    refetchInterval: 30000,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
  })
  const status = new Map<number, Status>(
    availability.data?.items.map((item) => [item.resource_id, item.status]) ?? [],
  )
  const spaces = floor.resources.filter((s) => availableFor(s, zone, preferred.party, equipment))
  const free = spaces.filter((s) => status.get(s.id) === 'available')
  const target = spaces.find((s) => s.id === preferred.space) ?? free[0] ?? spaces[0]
  const state = target && status.get(target.id)
  const collision =
    operator &&
    target &&
    availability.data?.items.find((row) => row.resource_id === target.id)?.first_conflict
  const other = availability.data?.my_booking_ids.length
  const canWrite = !!time && !!target && state === 'available' && !other && !availability.error
  const suggestions =
    target && !other && state && state !== 'available' ? alternatives(target, spaces, status) : []
  const fallback = useCallback(() => {
    set({ mode: 'list', notice: '3D를 표시할 수 없어 같은 공간을 목록으로 열었습니다.' })
  }, [set])

  useEffect(() => {
    if (!mobile) setSheet(false)
  }, [mobile])
  useEffect(() => {
    if (
      choice &&
      time &&
      (choice.date !== time.date || choice.start !== time.start || choice.duration !== time.duration)
    ) {
      set({
        choice: { ...choice, ...time },
        notice: '현재 영업시간과 예약 가능 시간에 맞춰 선택을 조정했습니다.',
      })
      setConfirm(null)
    }
  }, [choice, time, set])

  const save = useMutation({
    mutationFn: async ({ intent, note }: { intent: Confirmation; note: string }) => {
      const { space, slot, key, party, previous } = intent
      const input = { ...payload(slot), resource_id: space.id, floor_version: intent.floorVersion }
      if (operator) await api.block({ ...input, reason: note }, key)
      else await api.book({ ...input, party_size: party }, previous, key)
    },
    retry: retryWrite,
    onSuccess: (_, { intent }) => {
      set({ editing: null, choice: { ...intent.slot, space: intent.space.id, party: intent.party } })
      setConfirm(null)
      setSheet(false)
      setSuccess(intent)
      setIssue('')
      void refresh()
    },
    onError: (error) => {
      if (error instanceof ApiError && [404, 409, 422].includes(error.status)) {
        if (['LOCKED', 'STALE_VERSION'].includes(error.code) || error.status === 404) set({ editing: null })
        setConfirm(null)
        if (error.code === 'FLOOR_CHANGED') set({ notice: error.message })
        setIssue(error.message)
        if (mobile) setSheet(true)
        void refresh()
      }
    },
  })

  if (!floor.resources.length)
    return (
      <div className="empty">
        <CalendarDays />
        <h1>현재 운영 중인 공간이 없습니다</h1>
        <p>추후 운영 상태를 확인해 주세요.</p>
        {operator && (
          <button className="secondary" onClick={() => go('admin')}>
            운영 관리로 돌아가기
          </button>
        )}
      </div>
    )

  if (!time)
    return (
      <div className="empty">
        <CalendarDays />
        <h1>예약할 수 있는 날짜가 없습니다</h1>
        <p>영업 일정을 확인해 주세요.</p>
      </div>
    )

  function change(next: Partial<Selection>) {
    const desired = { ...preferred, ...time, space: target?.id ?? preferred.space, ...next }
    const adjusted = sanitizeSlot(floor, desired)
    if (adjusted) {
      set({ choice: { ...desired, ...adjusted } })
      if (adjusted.duration !== desired.duration)
        set({ notice: '마감 시간에 맞게 이용 시간을 조정했습니다.' })
    }
    setIssue('')
  }

  function select(id: number) {
    change({ space: id })
    if (mobile) setSheet(true)
  }

  function begin() {
    if (save.isPending || !target || !canWrite || !time) return
    save.reset()
    setIssue('')
    setReason('')
    setSheet(false)
    setConfirm({
      space: target,
      slot: time,
      party: preferred.party,
      key: crypto.randomUUID(),
      previous: editing,
      floorVersion: floor.version,
    })
  }

  const detail = target ? (
    <>
      <SpaceArt space={target} />
      <section>
        <div className="space-identity">
          <h2>{target.code}</h2>
          <span className={'pill ' + (state ?? '')}>{state ? statuses[state] : '조회 중'}</span>
        </div>
        <p className="zone-title">
          {zones[target.zone]} · {target.kind === 'room' ? '최대 ' + target.capacity + '인' : '1인 좌석'}
        </p>
        <Amenities items={target.features} />
      </section>
      <div className="slot-summary">
        <p>
          <CalendarDays size={16} />
          {dateText(time.date)}
        </p>
        <strong>
          {hoursText(time)} <small>{lengthText(time.duration)}</small>
        </strong>
      </div>
      {target.kind === 'room' && !operator && !other && (
        <label className="party-field">
          <span>
            <Users size={17} />
            이용 인원
          </span>
          <select
            value={preferred.party}
            aria-label="회의 인원"
            onChange={(e) => change({ party: Number(e.target.value) })}
          >
            {Array.from({ length: target.capacity }, (_, i) => (
              <option value={i + 1} key={i}>
                {i + 1}명
              </option>
            ))}
          </select>
        </label>
      )}
      {!!issue && (
        <p role="alert" className="issue">
          {issue}
        </p>
      )}
      {other ? (
        <div className="occupied">
          <p>
            {state === 'mine'
              ? '이 시간에 직접 예약한 공간입니다.'
              : '내 예약과 시간이 겹칩니다. 다른 시간을 선택하거나 예약을 변경해 주세요.'}
          </p>
          <button className="secondary full" onClick={() => go('me')}>
            내 예약 보기
            <ChevronRight size={17} />
          </button>
        </div>
      ) : state && state !== 'available' ? (
        <div className="occupied">
          <p>
            {collision && (
              <strong className="first-conflict">
                첫 충돌 · {hoursText(slotFor(collision))} {collision.kind === 'booking' ? '예약' : '점검'}
              </strong>
            )}
            {!issue &&
              !collision &&
              (state === 'blocked' ? '점검 중인 공간입니다. ' : '이미 예약된 공간입니다. ')}
            {suggestions.length
              ? '같은 시간에 이용할 수 있는 공간입니다.'
              : '다른 시간이나 구역을 선택해 주세요.'}
          </p>
          {suggestions.length > 0 && (
            <div className="alternatives">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => select(s.id)}
                  aria-label={
                    '대안 ' +
                    s.code +
                    ' ' +
                    recommendationReason(target, s) +
                    ' ' +
                    distanceInMeters(target, s).toFixed(2) +
                    'm 선택'
                  }
                >
                  <b>{s.code}</b> <span>{recommendationReason(target, s)}</span>{' '}
                  <small>{distanceInMeters(target, s).toFixed(2)}m</small>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <button className="primary full" onClick={begin} disabled={!canWrite || save.isPending}>
          {operator ? (
            <>
              <Wrench size={17} />
              점검 등록
            </>
          ) : (
            <>
              {editing ? '예약 변경하기' : '예약하기'}
              <ArrowRight size={19} />
            </>
          )}
        </button>
      )}
      {operator && state !== 'available' && (
        <button className="text-button full" onClick={() => go('admin')}>
          운영 관리로 돌아가기
        </button>
      )}
    </>
  ) : (
    <div className="empty">
      <h3>공간을 선택해 주세요</h3>
      <p>필터를 바꾸면 더 많은 공간을 볼 수 있습니다.</p>
    </div>
  )

  return (
    <>
      <div className="work-head">
        <div>
          <h1>
            {floor.name} <small>{floor.level}</small>
          </h1>
          <div className="availability-line" aria-live="polite">
            <span>
              <b>{availability.data ? free.length + '개 가능' : '조회 중'}</b> / 전체 {spaces.length}개
            </span>
            <span>{hoursText(time)}</span>
            <button
              className="refresh"
              aria-label="새로고침"
              title="예약 현황 새로고침"
              onClick={() => void refresh()}
              disabled={availability.isFetching}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
        <DateTools floor={floor} time={time} change={change} />
      </div>
      {editing && (
        <div className="edit-notice">
          <span>
            <b>{editing.code} 예약 변경 중</b> · 새 예약을 확정할 때까지 기존 예약을 유지합니다.
          </span>
          <button
            onClick={() => {
              set({ editing: null })
              setIssue('')
              go('me')
            }}
          >
            <X size={16} />
            변경 닫기
          </button>
        </div>
      )}
      {availability.error && (
        <Problem
          error={availability.error}
          retry={() => {
            if (editing) set({ editing: null })
            void refresh()
          }}
        />
      )}
      <div className="explore-grid">
        <SpaceBoard
          width={floor.width_mm / 1000}
          depth={floor.depth_mm / 1000}
          all={floor.resources}
          spaces={spaces}
          selected={target?.id}
          pick={select}
          mode={mode}
          zone={zone}
          status={status}
          fallback={fallback}
          equipment={equipment}
          party={preferred.party}
          view={(mode) => set({ mode })}
          chooseZone={(zone) => {
            set({ zone })
            setIssue('')
          }}
          apply={(party, equipment) => {
            set({ equipment })
            change({ party })
          }}
        />
        {!mobile && (
          <aside className="panel details" aria-label="선택한 공간">
            {detail}
          </aside>
        )}
        {mobile && target && (
          <button className="mobile-detail primary" onClick={() => setSheet(true)}>
            <span>
              {target.code} · {hoursText(time)}
            </span>
            상세 보기 <ChevronRight size={18} />
          </button>
        )}
      </div>
      {mobile && sheet && target && (
        <Dialog title="선택한 공간" variant="mobile-sheet" close={() => setSheet(false)}>
          <div className="details">{detail}</div>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={
            operator ? '점검을 등록할까요?' : confirm.previous ? '예약을 변경할까요?' : '예약을 확정할까요?'
          }
          close={() => {
            if (!save.isPending) setConfirm(null)
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!save.isPending) save.mutate({ intent: confirm, note: reason.trim() })
            }}
          >
            <Summary party={confirm.party} space={confirm.space} slot={confirm.slot} />
            {operator ? (
              <label className="reason">
                점검 사유
                <input
                  maxLength={100}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="예시 · 책상 수리"
                />
              </label>
            ) : (
              <p className="fineprint">
                {member.name}님 명의로 예약합니다. 시작 전까지 변경하거나 취소할 수 있습니다.
              </p>
            )}
            {save.error && <Problem error={save.error} />}
            {simulateConflict && !operator && !confirm.previous && (
              <button
                className="demo-conflict"
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  try {
                    simulateConflict?.({
                      ...payload(confirm.slot),
                      resource_id: confirm.space.id,
                      party_size: confirm.party,
                    })
                  } catch (error) {
                    if (!(error instanceof ApiError) || error.status !== 409) throw error
                  }
                  save.mutate({ intent: confirm, note: '' })
                }}
              >
                다른 회원이 먼저 예약한 상황 보기
              </button>
            )}
            <div className="modal-buttons">
              <button
                type="button"
                disabled={save.isPending}
                className="secondary"
                onClick={() => setConfirm(null)}
              >
                돌아가기
              </button>
              <button
                type="submit"
                className="primary"
                disabled={save.isPending || (operator && !reason.trim())}
              >
                {save.isPending
                  ? '저장 중…'
                  : operator
                    ? '점검 확정'
                    : confirm.previous
                      ? '변경 확정'
                      : '예약 확정'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {success && (
        <Dialog
          title={
            operator
              ? '점검을 등록했습니다'
              : success.previous
                ? '예약을 변경했습니다'
                : '예약이 확정됐습니다'
          }
          close={() => setSuccess(null)}
        >
          <Summary party={success.party} space={success.space} slot={success.slot} />
          <div className="modal-buttons">
            <button className="secondary" onClick={() => setSuccess(null)}>
              닫기
            </button>
            <button
              className="primary"
              onClick={() => {
                setSuccess(null)
                go(operator ? 'admin' : 'me')
              }}
            >
              <Check size={18} />
              {operator ? '운영 관리' : '내 예약 보기'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
