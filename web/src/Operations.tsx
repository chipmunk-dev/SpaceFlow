import { useCallback, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ChevronRight,
  Clock3,
  Grid2X2,
  History,
  LayoutDashboard,
  MapPin,
  Wrench,
} from 'lucide-react'
import { api } from './api'
import { Dialog, Loading, Problem } from './components'
import { SettingsWorkshop, type Section } from './SettingsWorkshop'
import { WeeklyReport } from './WeeklyReport'
import './management.css'
import {
  addDays,
  dateText,
  hoursText,
  sanitizeSlot,
  slotFor,
  zones,
  type Block,
  type Floor,
  type Zone,
} from './domain'
import { retryWrite, useRefresh } from './hooks'
import { useView } from './session'

const pages = [
  ['overview', '예약 현황', LayoutDashboard],
  ['layout', '공간 설정', Grid2X2],
  ['hours', '영업시간', Clock3],
  ['weekly', '주간 통계', ChartColumn],
  ['history', '변경 이력', History],
] as const

export function Operations({
  floor,
  visible,
  notifyDirty,
}: {
  floor: Floor
  visible: boolean
  notifyDirty: (value: boolean) => void
}) {
  const [section, setSection] = useState<Section>('overview')
  const [zone, setZone] = useState<Zone | undefined>()
  const [dirty, setDirty] = useState(false)
  const showDates = section === 'overview' || section === 'weekly'
  const onChange = useCallback(
    (value: boolean) => {
      setDirty(value)
      notifyDirty(value)
    },
    [notifyDirty],
  )
  const { go, set, choice } = useView()
  const [date, setDate] = useState(choice?.date ?? addDays(floor.today, 1))
  const [pending, setPending] = useState<{ block: Block; key: string } | null>(null)
  const refresh = useRefresh()
  const query = useQuery({
    queryKey: ['work', 'operations', date, zone, floor.version],
    queryFn: ({ signal }) => api.operations(date, signal, zone),
    enabled: visible && section === 'overview',
    refetchInterval: 30000,
  })
  const release = useMutation({
    mutationFn: ({ block, key }: NonNullable<typeof pending>) => api.release(block.id, key),
    retry: retryWrite,
    onSuccess: () => {
      setPending(null)
      set({ notice: '점검을 해제했습니다. 이미 시작된 30분 구간은 유지됩니다.' })
      void refresh()
    },
    onError: () => void refresh(),
  })
  const overview = query.data
  const slot = sanitizeSlot(floor, { date, start: 600, duration: 60 })
  const target = zone
    ? floor.resources.find((s) => s.zone === zone)
    : (floor.resources.find((s) => s.id === 11) ?? floor.resources[0])
  function explore() {
    if (!slot || date !== slot.date || !target) return
    set({
      choice: { ...slot, space: target.id, party: 1 },
      editing: null,
      zone: zone ?? 'all',
      equipment: [],
    })
    go('explore')
  }

  return (
    <>
      <div className="work-head admin-head">
        <div>
          <h1>운영 관리</h1>
          <p>
            {floor.name} · {floor.level} · 운영 중 {floor.resources.length}개 공간
          </p>
        </div>
        {showDates && (
          <div className="time-select report-filters">
            <label>
              <MapPin />
              <select
                aria-label="운영 구역"
                value={zone ?? 'all'}
                onChange={(e) => setZone(e.target.value === 'all' ? undefined : (e.target.value as Zone))}
              >
                <option value="all">전체 구역</option>
                {(Object.keys(zones) as Zone[]).map((key) => (
                  <option value={key} key={key}>
                    {key} · {zones[key]}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <label>
              <input
                type="date"
                aria-label="날짜"
                value={date}
                min={addDays(floor.today, -365)}
                max={addDays(floor.today, floor.days - 1)}
                onChange={(e) => {
                  if (e.target.validity.valid && e.target.value) setDate(e.target.value)
                }}
              />
            </label>
          </div>
        )}
      </div>
      <div className="management-nav" role="group" aria-label="운영 메뉴">
        {pages.map(([key, title, Icon]) => (
          <button key={key} aria-pressed={key === section} onClick={() => setSection(key)}>
            <Icon size={17} />
            {title}
          </button>
        ))}
        {dirty && <span>저장 전</span>}
      </div>
      <SettingsWorkshop
        section={visible ? section : 'overview'}
        open={setSection}
        floor={floor}
        notifyDirty={onChange}
      />
      {visible && section === 'weekly' && (
        <WeeklyReport
          floor={floor}
          date={date}
          zone={zone}
          change={setDate}
          selectDay={(value) => {
            setDate(value)
            setSection('overview')
          }}
        />
      )}
      {section === 'overview' && (
        <>
          {query.isPending && <Loading />}
          {query.error && <Problem error={query.error} retry={() => query.refetch()} />}
          {overview && (
            <>
              <section className="stats" aria-label="예약 통계">
                <article className="panel">
                  <p>예약률</p>
                  <b>{overview.stats.rate == null ? '집계 없음' : overview.stats.rate.toFixed(1) + '%'}</b>
                  <span>
                    예약 {overview.stats.reserved}칸 / 운영 {overview.stats.capacity}칸
                  </span>
                </article>
                <article className="panel">
                  <p>확정한 예약</p>
                  <b>{overview.bookings.length}건</b>
                  <span>취소한 예약 제외</span>
                </article>
                <article className="panel">
                  <p>점검 시간</p>
                  <b>{overview.stats.blocked / 2}시간</b>
                  <span>{zone ? zones[zone] + ' 합계' : '모든 공간 합계'}</span>
                </article>
              </section>
              <p className="stats-note">
                한 칸은 30분입니다. 예약률은 점검 시간을 뺀 운영 시간 중 예약이 확정된 비율입니다.
              </p>
              <div className="operations-grid">
                <section className="panel admin-panel">
                  <h2>
                    <CalendarDays size={21} />
                    {dateText(date)} 예약 현황
                  </h2>
                  {!overview.bookings.length && <p className="muted">등록된 예약이 없습니다.</p>}
                  {overview.bookings.map((booking) => (
                    <div key={booking.id} className="admin-item">
                      <div>
                        <b>
                          {booking.code} · {zones[booking.zone]}
                        </b>
                        <p>
                          {hoursText(slotFor(booking))} · {booking.party_size}인
                        </p>
                      </div>
                      <span className="serial">#{String(booking.id).padStart(4, '0')}</span>
                    </div>
                  ))}
                </section>
                <section className="panel admin-panel">
                  <h2>
                    <Wrench size={21} />
                    공간 점검
                  </h2>
                  {!overview.blocks.length && <p className="muted">선택한 날짜에 점검이 없습니다.</p>}
                  {overview.blocks.map((block) => (
                    <div key={block.id} className="admin-item">
                      <div>
                        <b>
                          {block.code} · {block.reason}
                        </b>
                        <p>{hoursText(slotFor(block))}</p>
                      </div>
                      {Date.parse(block.ends_at) > Date.parse(floor.now) && (
                        <button
                          className="outline"
                          onClick={() => {
                            release.reset()
                            setPending({ block, key: crypto.randomUUID() })
                          }}
                        >
                          해제
                        </button>
                      )}
                    </div>
                  ))}
                  {date === slot?.date && target && (
                    <button className="primary full" onClick={explore}>
                      점검할 공간 선택
                      <ChevronRight size={17} />
                    </button>
                  )}
                </section>
              </div>
            </>
          )}
          {pending && (
            <Dialog
              title={pending.block.code + ' 점검을 해제할까요?'}
              close={() => {
                if (!release.isPending) setPending(null)
              }}
            >
              <p className="fineprint">
                {dateText(date)} · {hoursText(slotFor(pending.block))}
                <br />
                시작하지 않은 시간대가 다시 열립니다.
              </p>
              {release.error && <Problem error={release.error} />}
              <div className="modal-buttons">
                <button className="secondary" onClick={() => setPending(null)} disabled={release.isPending}>
                  유지
                </button>
                <button
                  className="primary"
                  onClick={() => release.mutate(pending)}
                  disabled={release.isPending}
                >
                  점검 해제
                </button>
              </div>
            </Dialog>
          )}
        </>
      )}
    </>
  )
}
