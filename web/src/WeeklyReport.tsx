import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react'
import { api } from './api'
import { Loading, Problem } from './components'
import { addDays, dateText, type Floor, type Zone } from './domain'
import { weekStart, totalOf, weekdays } from './management'

const percent = (n: number | null) => (n === null ? '집계 없음' : n.toFixed(1) + '%')
type Props = {
  date: string
  zone?: Zone
  floor: Floor
  selectDay: (value: string) => void
  change: (value: string) => void
}
export function WeeklyReport({ date, zone, floor, selectDay, change }: Props) {
  const start = weekStart(date)
  const end = addDays(start, 6)
  const report = useQuery({
    queryKey: ['work', 'weekly', start, zone, floor.version],
    queryFn: ({ signal }) => api.stats(addDays(start, -7), end, zone, signal),
    refetchInterval: 30000,
  })
  if (report.isPending) return <Loading label="주간 예약률을 계산하고 있어요" />
  if (report.error) return <Problem error={report.error} retry={() => report.refetch()} />
  const previous = report.data.days.slice(0, 7)
  const days = report.data.days.slice(7)
  const total = totalOf(days)
  const prior = totalOf(previous)
  const diff =
    total.rate != null && prior.rate != null ? Math.round((total.rate - prior.rate) * 10) / 10 : null
  const maximum = Math.max(5, Math.ceil(Math.max(...report.data.days.map((d) => d.rate ?? 0)) / 5) * 5)
  return (
    <section className="panel weekly">
      <header>
        <div>
          <h2>
            <TrendingUp size={21} />
            주간 예약률
          </h2>
          <p>
            {dateText(start)} — {dateText(end)}
          </p>
        </div>
        <div>
          <button
            aria-label="이전 주"
            className="icon-button"
            disabled={addDays(start, -7) < addDays(floor.today, -365)}
            onClick={() => change(addDays(start, -7))}
          >
            <ChevronLeft size={18} />
          </button>
          <button className="this-week" onClick={() => change(floor.today)}>
            이번 주
          </button>
          <button
            aria-label="다음 주"
            className="icon-button"
            disabled={addDays(start, 7) > addDays(floor.today, floor.days - 1)}
            onClick={() => change(addDays(start, 7))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </header>
      <div className="week-cards">
        <div>
          <span>선택한 주</span>
          <b>{percent(total.rate)}</b>
          <small>
            예약 {total.reserved}칸 / 운영 {total.capacity}칸
          </small>
        </div>
        <div>
          <span>지난주 대비</span>
          <b>{diff === null ? '비교 없음' : (diff > 0 ? '+' : '') + diff.toFixed(1) + '%p'}</b>
          <small>지난주 {percent(prior.rate)}</small>
        </div>
        <div>
          <span>점검 시간</span>
          <b>{total.blocked / 2}시간</b>
          <small>예약 가능 시간에서 제외</small>
        </div>
      </div>
      <div className="chart-head">
        <span>요일별 예약률</span>
        <div>
          <i />
          지난주
          <i />
          선택한 주
        </div>
      </div>
      <div className="bars" role="group" aria-label="요일별 예약률 비교">
        <div aria-hidden="true" className="bar-scale">
          <span>{maximum}%</span>
          <span>{maximum / 2}%</span>
          <span>0%</span>
        </div>
        {days.map((row, i) => {
          const before = previous[i]
          const value = percent(row.rate)
          return (
            <button
              key={row.date}
              disabled={
                row.date < addDays(floor.today, -365) || row.date > addDays(floor.today, floor.days - 1)
              }
              aria-description={
                dateText(row.date) + ' ' + value + ' · 지난주 ' + percent(before.rate) + ' · 상세 보기'
              }
              aria-current={date === row.date ? 'date' : undefined}
              title={dateText(row.date) + ' · 선택한 주 ' + value + ' · 지난주 ' + percent(before.rate)}
              onClick={() => selectDay(row.date)}
            >
              <span>{row.rate == null ? '—' : value}</span>
              <div className="bar-track">
                {[before.rate, row.rate].map((v, index) => (
                  <i key={index} style={{ height: (v ? Math.max(2, (v * 100) / maximum) : 0) + '%' }} />
                ))}
              </div>
              <b>
                {weekdays[i]}
                <small>
                  {Number(row.date.slice(5, 7))}/{Number(row.date.slice(8))}
                </small>
              </b>
            </button>
          )
        })}
      </div>
      <p className="chart-foot">
        요일을 선택하면 당일 예약과 점검이 열립니다. 주간 예약률은 7일간의 전체 예약 칸을 점검 제외 운영
        칸으로 나눈 값입니다.
      </p>
    </section>
  )
}
