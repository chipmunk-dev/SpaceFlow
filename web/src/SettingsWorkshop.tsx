import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowRight, Check, CheckCircle2, RotateCcw } from 'lucide-react'
import { api, ApiError } from './api'
import { Dialog, Loading, Problem } from './components'
import { addDays, dateText, hoursText, slotFor, type DayHours, type Floor } from './domain'
import { retryWrite, useRefresh } from './hooks'
import { LayoutEditor } from './LayoutEditor'
import { HoursEditor, HistoryView } from './HoursEditor'
import {
  describeChange,
  hoursAt,
  invalidHours,
  layoutErrors,
  patchOf,
  sameHours,
  weekdays,
  weekdaysText,
  type FloorPatch,
  type ManagedSpace,
  type Review,
  type Settings,
} from './management'
import { useView } from './session'

export type Section = 'overview' | 'layout' | 'hours' | 'history' | 'weekly'
type Props = {
  section: Section
  floor: Floor
  open: (section: Section) => void
  notifyDirty: (value: boolean) => void
}
type Draft = { settings: Settings; spaces: ManagedSpace[]; effective: string; hours: DayHours[] }

function Breakdown({ settings, patch, review }: { settings: Settings; patch: FloorPatch; review: Review }) {
  const prior = hoursAt(settings, patch.effective_on ?? settings.today)
  return (
    <>
      <div className={'assessment ' + (review.blocking_count ? 'has-conflict' : '')}>
        {review.blocking_count ? <AlertCircle size={21} /> : <CheckCircle2 size={21} />}
        <div>
          <b>
            {review.blocking_count
              ? '저장할 수 없는 일정 ' + review.blocking_count + '건'
              : '저장할 수 있습니다'}
          </b>
          <p>
            {review.blocking_count
              ? '예약이나 점검이 유지되도록 설정을 다시 조정해 주세요.'
              : review.affected_count
                ? '기존 예약과 점검을 유지하고 설정만 변경합니다.'
                : '영향을 받는 예약과 점검이 없습니다.'}
          </p>
        </div>
      </div>
      <div className="review-details">
        {patch.resources.length > 0 && (
          <>
            <h3>공간 {patch.resources.length}개 · 즉시 적용</h3>
            {patch.resources.map((s) => (
              <p key={s.id}>
                <b>{s.code}</b>{' '}
                {describeChange(
                  settings.resources.find((item) => item.id === s.id)!,
                  s,
                )}
              </p>
            ))}
          </>
        )}
        {patch.opening_hours.length > 0 && (
          <>
            <h3>영업시간 · {patch.effective_on}부터</h3>
            {patch.opening_hours.map((row) => (
              <p key={row.weekday}>
                <b>{weekdays[row.weekday - 1]}요일</b> {weekdaysText(prior[row.weekday - 1])} →{' '}
                {weekdaysText(row)}
              </p>
            ))}
          </>
        )}
        {review.impacts.length > 0 && (
          <>
            <h3>관련 예약·점검 {review.affected_count}건</h3>
            {review.impacts.map((item) => {
              const time = slotFor(item)
              return (
                <div className={'impact-line' + (item.blocking ? ' stop' : '')} key={item.kind + item.id}>
                  <span>
                    <b>
                      {item.code} · {item.kind === 'booking' ? '예약' : '점검'}
                    </b>{' '}
                    {dateText(time.date)} {hoursText(time)}
                  </span>
                  <small>{item.reason}</small>
                </div>
              )
            })}
          </>
        )}
      </div>
    </>
  )
}

export function SettingsWorkshop({ section, floor, open, notifyDirty }: Props) {
  const { set } = useView()
  const refresh = useRefresh()
  const source = useQuery({
    queryKey: ['work', 'admin-settings'],
    queryFn: ({ signal }) => api.settings(signal),
    enabled: section !== 'overview' && section !== 'weekly',
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
  })
  const [editing, setEditing] = useState<Draft | null>(null)
  const [selected, setSelected] = useState(11)
  const [confirm, setConfirm] = useState<{ patch: FloorPatch; key: string } | null>(null)
  const [reset, setReset] = useState(false)
  const review = useMutation({ mutationFn: api.preview })
  const save = useMutation({
    mutationFn: ({ patch, key }: NonNullable<typeof confirm>) => api.configure(patch, key),
    retry: retryWrite,
    onSuccess: async (result) => {
      await refresh()
      setConfirm(null)
      setEditing(null)
      set({ notice: '운영 설정을 저장했습니다 · v' + result.version })
    },
  })
  const fresh = source.data
  const settings = editing?.settings ?? fresh
  const effective = editing?.effective ?? addDays(settings?.today ?? floor.today, 1)
  const spaces = editing?.spaces ?? settings?.resources ?? []
  const hours = editing?.hours ?? (settings ? hoursAt(settings, effective) : [])
  const patch = settings ? patchOf(settings, spaces, effective, hours) : null
  const dirty = !!patch && (patch.resources.length > 0 || patch.opening_hours.length > 0)
  useEffect(() => {
    notifyDirty(dirty)
  }, [dirty, notifyDirty])
  useEffect(() => {
    if (
      !dirty &&
      editing &&
      fresh &&
      (fresh.version !== editing.settings.version || fresh.today !== editing.settings.today)
    )
      setEditing(null)
  }, [dirty, editing, fresh])
  useEffect(() => {
    if (!dirty) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])

  if (section === 'overview' || section === 'weekly') return null
  if (!settings || !patch)
    return source.error ? (
      <Problem error={source.error} retry={() => source.refetch()} />
    ) : (
      <Loading label="운영 설정을 불러오고 있어요" />
    )
  const state = { settings, spaces, hours, effective }
  const errors = layoutErrors(floor, spaces, settings.fixed)
  const invalid = hours.find(invalidHours)
  const stale =
    dirty &&
    ((fresh && fresh.version !== settings.version) ||
      floor.today !== settings.today ||
      (floor.version !== undefined && floor.version > settings.version))
  const staleMessage =
    '다른 화면에서 설정이 변경됐거나 날짜가 바뀌었습니다. 최신 설정을 불러와 다시 검토해 주세요.'
  function update(id: number, change: Partial<ManagedSpace>) {
    setEditing({
      ...state,
      spaces: spaces.map((space) => (space.id === id ? { ...space, ...change } : space)),
    })
  }
  function changeDate(date: string) {
    const next = hoursAt(state.settings, date)
    const original = hoursAt(state.settings, effective)
    setEditing({
      ...state,
      effective: date,
      hours: hours.map((row, i) => (sameHours(row, original[i]) ? next[i] : row)),
    })
  }
  function begin(input: FloorPatch) {
    save.reset()
    review.reset()
    setConfirm({ patch: input, key: crypto.randomUUID() })
    review.mutate(input)
  }
  const analysis = (save.error instanceof ApiError && save.error.review) || review.data
  const failed = save.error ?? review.error
  const needsReload =
    (failed instanceof ApiError && failed.code === 'STALE_VERSION') || (!save.isPending && stale)
  const blocked = !!analysis?.blocking_count || needsReload
  const checkDisabled = !dirty || !!errors.size || !!invalid || !!stale || save.isPending

  return (
    <>
      {section !== 'history' && (
        <div className={'setting-bar' + (dirty ? ' has-draft' : '')}>
          <div>
            <span className="floor-version">v{settings.version}</span>
            {dirty ? (
              <strong>
                {[
                  patch.resources.length ? '공간 ' + patch.resources.length + '개' : '',
                  patch.opening_hours.length ? '영업시간 ' + patch.opening_hours.length + '일' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                변경
              </strong>
            ) : (
              <span>
                {section === 'layout'
                  ? '공간별 위치와 정원, 설비를 관리합니다.'
                  : '선택한 적용일부터 요일별로 반복합니다.'}
              </span>
            )}
          </div>
          <div>
            <button className="restore-all" disabled={!dirty} onClick={() => setReset(true)}>
              <RotateCcw size={16} />
              {stale ? '최신 설정 불러오기' : '변경 취소'}
            </button>
            <button className="primary" onClick={() => begin(patch)} disabled={checkDisabled}>
              변경 검토
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}
      {stale && (
        <div className="setting-alert" role="alert">
          {staleMessage}
        </div>
      )}
      {!!errors.size && section !== 'history' && (
        <div className="setting-alert jump-alert" role="alert">
          <span>{errors.values().next().value}</span>
          <button
            onClick={() => {
              setSelected([...errors.keys()][0])
              open('layout')
            }}
          >
            공간 확인
          </button>
        </div>
      )}
      {invalid && section === 'layout' && (
        <div className="setting-alert jump-alert" role="alert">
          <span>{weekdays[invalid.weekday - 1]}요일 개점과 마감 시각을 확인해 주세요.</span>
          <button onClick={() => open('hours')}>영업시간 확인</button>
        </div>
      )}
      {section === 'layout' && (
        <LayoutEditor
          floor={floor}
          settings={settings}
          spaces={spaces}
          selected={selected}
          select={setSelected}
          update={update}
          errors={errors}
        />
      )}
      {section === 'hours' && (
        <HoursEditor
          settings={settings}
          effective={effective}
          hours={hours}
          changeDate={changeDate}
          changeHours={(hours) => setEditing({ ...state, hours })}
        />
      )}
      {section === 'history' && <HistoryView settings={fresh ?? settings} />}
      {confirm && (
        <Dialog
          title="변경 사항 검토"
          variant="review-dialog"
          close={() => {
            if (!save.isPending) setConfirm(null)
          }}
        >
          {review.isPending && <Loading label="예약과 점검을 확인하고 있어요" />}
          {needsReload && !failed && (
            <div className="setting-alert" role="alert">
              {staleMessage}
            </div>
          )}
          {analysis && !needsReload && (
            <Breakdown settings={settings} patch={confirm.patch} review={analysis} />
          )}
          {failed && <Problem error={failed} />}
          <div className="modal-buttons">
            <button className="secondary" onClick={() => setConfirm(null)} disabled={save.isPending}>
              수정으로 돌아가기
            </button>
            {needsReload ? (
              <button
                className="primary"
                onClick={() => {
                  setConfirm(null)
                  setReset(true)
                }}
              >
                최신 설정 불러오기
              </button>
            ) : analysis && !blocked ? (
              <button className="primary" disabled={save.isPending} onClick={() => save.mutate(confirm)}>
                <Check size={17} />
                {save.isPending ? '저장 중…' : '설정 저장'}
              </button>
            ) : review.error ? (
              <button className="primary" onClick={() => review.mutate(confirm.patch)}>
                다시 검토
              </button>
            ) : null}
          </div>
        </Dialog>
      )}
      {reset && (
        <Dialog title="작성 중인 변경을 취소할까요?" close={() => setReset(false)}>
          <p className="fineprint">
            저장하지 않은 공간과 영업시간 변경을 모두 지우고 최신 설정을 불러옵니다.
          </p>
          <div className="modal-buttons">
            <button className="secondary" onClick={() => setReset(false)}>
              계속 편집
            </button>
            <button
              className="primary"
              onClick={async () => {
                const result = await source.refetch()
                if (result.isError) {
                  set({ notice: '설정을 다시 불러오지 못해 입력을 유지했습니다.' })
                  setReset(false)
                  return
                }
                setEditing(null)
                setReset(false)
              }}
            >
              변경 취소
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
