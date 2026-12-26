import { lazy, Suspense, useState, useRef, useLayoutEffect, Component, type ReactNode } from 'react'
import { Armchair, Box, Check, List, SlidersHorizontal, Users } from 'lucide-react'
import {
  features,
  statuses,
  seatLabel,
  zones,
  type Feature,
  type Mode,
  type Space,
  type Status,
  type Zone,
} from './domain'
import { Dialog, Loading } from './components'

export const RoomMap = lazy(() => import('./RoomMap'))

export type MapProps = {
  preview?: boolean
  width: number
  depth: number
  all: Space[]
  spaces: Space[]
  selected?: number
  status: Map<number, Status>
  pick: (id: number) => void
  fallback: () => void
}

type Props = MapProps & {
  mode: Mode
  zone: 'all' | Zone
  equipment: Feature[]
  party: number
  chooseZone: (zone: 'all' | Zone) => void
  view: (mode: Mode) => void
  apply: (count: number, features: Feature[]) => void
}

function Filters({
  close,
  party,
  equipment,
  apply,
}: Pick<Props, 'party' | 'equipment' | 'apply'> & { close: () => void }) {
  const [size, setSize] = useState(party)
  const [chosen, setChosen] = useState(equipment)
  function toggle(item: Feature) {
    setChosen((list) => (list.includes(item) ? list.filter((f) => f !== item) : [...list, item]))
  }

  return (
    <Dialog title="공간 필터" close={close}>
      <div className="filter-modal">
        <h3>이용 인원</h3>
        <div className="people-count">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} aria-pressed={size === n} onClick={() => setSize(n)}>
              {n}명
            </button>
          ))}
        </div>
        <h3>필수 조건</h3>
        <div className="feature-toggle">
          {(Object.keys(features) as Feature[]).map((f) => (
            <button key={f} aria-pressed={chosen.includes(f)} onClick={() => toggle(f)}>
              <span className="tiny-check">{chosen.includes(f) && <Check size={14} />}</span>
              {features[f]}
            </button>
          ))}
        </div>
        <div className="modal-buttons">
          <button
            className="secondary"
            onClick={() => {
              setSize(1)
              setChosen([])
            }}
          >
            초기화
          </button>
          <button
            className="primary"
            onClick={() => {
              apply(size, chosen)
              close()
            }}
          >
            필터 적용
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export class MapGuard extends Component<{ fallback: () => void; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    if (import.meta.env.DEV) console.warn('3D map unavailable', error.stack)
    this.props.fallback()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function SpaceBoard(props: Props) {
  const { mode, zone, spaces, status, selected, pick, equipment, party } = props
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const parent = list.current
    const item = parent?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (!parent || !item) return
    const reveal = () => {
      const rect = item.getBoundingClientRect()
      const bounds = parent.getBoundingClientRect()
      if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
        const gap = parseFloat(getComputedStyle(parent).rowGap) || 0
        const above = Math.floor((bounds.height - rect.height) / 2 / (rect.height + gap))
        parent.scrollTop += rect.top - bounds.top - above * (rect.height + gap) - 4
      }
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(parent)
    observer.observe(item)
    return () => observer.disconnect()
  }, [selected, mode, zone, equipment, party])
  const filterCount = equipment.length + (party > 1 ? 1 : 0)

  return (
    <section className="space-board panel" aria-label="공간 선택">
      <div className="board-head">
        <div className="zone-group" role="group" aria-label="구역">
          {(['all', 'A', 'B', 'C', 'M'] as const).map((z) => (
            <button key={z} onClick={() => props.chooseZone(z)} aria-pressed={zone === z}>
              {z === 'all' ? '전체' : zones[z]}
            </button>
          ))}
        </div>
        <div className="board-actions">
          <button
            aria-label="공간 필터"
            onClick={() => setOpen(true)}
            className={'filter-trigger ' + (filterCount ? 'on' : '')}
          >
            <SlidersHorizontal size={18} />
            <span>필터</span>
            {filterCount > 0 && <b>{filterCount}</b>}
          </button>
          <div className="view-switch" role="group" aria-label="보기 방식">
            <button aria-pressed={mode === 'map'} onClick={() => props.view('map')}>
              <Box size={17} />
              3D 배치도
            </button>
            <button aria-pressed={mode === 'list'} onClick={() => props.view('list')}>
              <List size={18} />
              목록
            </button>
          </div>
        </div>
      </div>
      {filterCount > 0 && (
        <div className="applied">
          <span>
            {[party > 1 ? party + '명 이상' : '', ...equipment.map((f) => features[f])]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button onClick={() => props.apply(1, [])}>조건 지우기</button>
        </div>
      )}
      {!spaces.length ? (
        <div className="empty">
          <Armchair />
          <h3>조건에 맞는 공간이 없습니다</h3>
          <p>다른 구역을 보거나 필터를 조정해 보세요.</p>
          <button
            className="secondary"
            onClick={() => {
              props.chooseZone('all')
              props.apply(1, [])
            }}
          >
            모든 공간 보기
          </button>
        </div>
      ) : mode === 'map' ? (
        <MapGuard fallback={props.fallback}>
          <Suspense fallback={<Loading label="3D 배치도를 준비하고 있어요" />}>
            <RoomMap {...props} />
          </Suspense>
        </MapGuard>
      ) : (
        <div className="space-list" ref={list}>
          {spaces.map((s) => {
            const state = status.get(s.id)
            const Icon = s.kind === 'room' ? Users : Armchair
            return (
              <button
                key={s.id}
                className={'space-item ' + (state || '')}
                aria-pressed={selected === s.id}
                aria-label={seatLabel(s, state)}
                onClick={() => pick(s.id)}
              >
                <span className="item-top">
                  <b>{s.code}</b>{' '}
                  <span className={'pill ' + (state ?? '')}>{state ? statuses[state] : '조회 중'}</span>
                </span>{' '}
                <span className="item-sub">
                  <Icon size={15} />
                  {zones[s.zone]} · {s.kind === 'room' ? s.capacity + '인' : '1인석'}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <div className="legend">
        <span>
          <i />
          가능
        </span>
        <span>
          <i className="selected">
            <Check size={11} />
          </i>
          선택
        </span>
        <span>
          <i className="taken">×</i>예약됨
        </span>
        <span>
          <i className="blocked">!</i>점검
        </span>
        <span>
          <i className="mine">
            <Check size={11} />
          </i>
          내 예약
        </span>
        {mode === 'map' && <small>자리 번호를 선택하세요</small>}
      </div>
      {open && (
        <Filters close={() => setOpen(false)} party={party} equipment={equipment} apply={props.apply} />
      )}
    </section>
  )
}
