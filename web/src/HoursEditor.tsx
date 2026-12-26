import { CalendarDays, ChevronRight, Copy, History, Info } from 'lucide-react'
import { Switch } from './LayoutEditor'
import { addDays, clock, dateText, seoul, type DayHours } from './domain'
import {
  describeChange,
  hoursAt,
  invalidHours,
  nextYear,
  sameHours,
  weekdays,
  weekdaysText,
  type Settings,
} from './management'

type Props = {
  settings: Settings
  effective: string
  hours: DayHours[]
  changeDate: (date: string) => void
  changeHours: (hours: DayHours[]) => void
}
const times = Array.from({ length: 48 }, (_, index) => clock(index * 30))
export function HoursEditor({ settings, effective, hours, changeDate, changeHours }: Props) {
  const next = addDays(settings.today, 1)
  const current = hoursAt(settings, effective)
  const max = nextYear(settings.today)
  function update(day: number, edit: Partial<DayHours>) {
    changeHours(hours.map((row) => (row.weekday === day ? { ...row, ...edit } : row)))
  }
  function copyWeek() {
    changeHours(hours.map((row) => (row.weekday < 6 ? { ...hours[0], weekday: row.weekday } : row)))
  }
  return (
    <div className="hours-editor">
      <section className="panel hours-table">
        <header>
          <div>
            <h2>요일별 영업시간</h2>
            <p>한국 시간 기준 · 30분 단위</p>
          </div>
          <button className="outline" onClick={copyWeek}>
            <Copy size={16} />
            월요일 설정을 화~금에 복사
          </button>
        </header>
        <div className="hour-grid hours-labels" aria-hidden="true">
          <span>요일</span>
          <span>영업</span>
          <span>개점</span>
          <span>마감</span>
        </div>
        {hours.map((row) => {
          const name = weekdays[row.weekday - 1] + '요일'
          const invalid = invalidHours(row)
          const changed = !sameHours(row, current[row.weekday - 1])
          return (
            <div
              className={'schedule-line' + (changed ? ' modified' : '') + (row.closed ? ' closed' : '')}
              key={row.weekday}
            >
              <div className="hour-grid">
                <b>{name}</b>
                <div className="open-status">
                  <Switch
                    label={name + ' 영업'}
                    checked={!row.closed}
                    onChange={() =>
                      update(row.weekday, {
                        closed: row.closed ? 0 : 1,
                        ...(invalid ? { opens: '09:00:00', closes: '22:00:00' } : {}),
                      })
                    }
                  />
                  <span>{row.closed ? '휴무' : '영업'}</span>
                </div>
                {(['opens', 'closes'] as const).map((key) => (
                  <select
                    key={key}
                    disabled={!!row.closed}
                    aria-label={name + (key === 'opens' ? ' 개점' : ' 마감')}
                    aria-invalid={invalid}
                    value={row[key]}
                    onChange={(e) => update(row.weekday, { [key]: e.target.value })}
                  >
                    {times.map((t) => (
                      <option key={t} value={t + ':00'}>
                        {t}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
              {invalid && (
                <p className="time-error" role="alert">
                  마감 시각은 개점보다 늦어야 합니다.
                </p>
              )}
            </div>
          )
        })}
      </section>
      <aside className="hours-sidebar">
        <section className="panel schedule-card">
          <h2>
            <CalendarDays size={20} />
            적용 시작일
          </h2>
          <input
            type="date"
            aria-label="영업시간 적용 시작일"
            value={effective}
            min={next}
            max={max}
            onChange={(e) => {
              if (e.target.value >= next && e.target.value <= max) changeDate(e.target.value)
            }}
          />
          <p>지정한 날짜부터 변경한 요일마다 반복합니다. 오늘 영업시간과 이미 지난 일정은 유지됩니다.</p>
          <div className="schedule-hint">
            <Info size={17} />
            <span>기존 예약이나 점검이 새 영업시간을 벗어나면 저장 전에 알려드립니다.</span>
          </div>
        </section>
        <section className="panel schedule-card">
          <h2>적용 예정</h2>
          {!settings.upcoming_hours.length && <p>예정된 일정 변경이 없습니다.</p>}
          {settings.upcoming_hours.map((row) => (
            <button
              key={row.effective_on + row.weekday}
              className="planned-hour"
              onClick={() => changeDate(row.effective_on)}
            >
              <span>
                {row.effective_on}부터 · {weekdays[row.weekday - 1]}요일<b>{weekdaysText(row)}</b>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </section>
      </aside>
    </div>
  )
}

export function HistoryView({ settings }: { settings: Settings }) {
  return (
    <section className="panel change-history">
      <header>
        <h2>변경 이력</h2>
        <p>최근 20건 · 한국 시간</p>
      </header>
      {!settings.history.length && (
        <div className="empty">
          <History />
          <h3>저장한 변경이 없습니다</h3>
          <p>공간 설정과 영업시간을 저장하면 여기에 기록됩니다.</p>
        </div>
      )}
      {settings.history.map((log) => {
        const stamp = seoul(log.at)
        return (
          <article key={log.version}>
            <b>v{log.version}</b>
            <div>
              {log.codes.length > 0 && <h3>{log.codes.join(', ')} 공간 설정</h3>}
              {!!log.weekdays.length && (
                <h3>
                  {log.weekdays.map((n) => weekdays[n - 1]).join('·')}요일 영업시간 · {log.effective_on}부터
                </h3>
              )}
              <p>
                {log.operator} · {stamp.date.slice(0, 4)}년 {dateText(stamp.date)} {clock(stamp.minutes)}
              </p>
              <details className="history-detail">
                <summary>변경 전후 비교</summary>
                {log.after.resources.map((item) => (
                  <p key={item.id}>
                    <b>{item.code}</b>
                    {describeChange(
                      log.before.resources.find((old) => old.id === item.id)!,
                      item,
                    )}
                  </p>
                ))}
                {log.after.opening_hours.map((row) => (
                  <p key={row.weekday}>
                    <b>{weekdays[row.weekday - 1]}요일</b>
                    {weekdaysText(
                      log.before.opening_hours.find((old) => old.weekday === row.weekday)!,
                    )} → {weekdaysText(row)}
                  </p>
                ))}
              </details>
            </div>
          </article>
        )
      })}
    </section>
  )
}
