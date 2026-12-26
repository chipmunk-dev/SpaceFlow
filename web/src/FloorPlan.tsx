import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import type { Floor } from './domain'
import { box, type ManagedSpace, type Obstacle } from './management'

type Props = {
  floor: Floor
  spaces: ManagedSpace[]
  fixed: Obstacle[]
  selected: number
  errors: Map<number, string>
  select: (id: number) => void
  update: (id: number, patch: Partial<ManagedSpace>) => void
}
type Drag = { id: number; pointer: number; x: number; z: number; fromX: number; fromZ: number }
const snap = (n: number) => Math.round(n / 50) * 50
const bound = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function Furniture({
  space: s,
  selected,
  invalid,
}: {
  space: ManagedSpace
  selected: boolean
  invalid: boolean
}) {
  const room = s.kind === 'room'
  const half = s.width_mm / 2
  const depth = s.depth_mm / 2
  const fill = invalid ? '#ffefe0' : selected ? '#00785d' : !s.active ? '#edf0ee' : room ? '#e9f1eb' : '#fff'
  const stroke = invalid ? '#bc4f20' : selected ? '#005b45' : !s.active ? '#bccac3' : '#93aa9d'
  const chair = selected ? '#67b797' : s.zone === 'C' ? '#608785' : '#88a993'
  const footprint = box(s)
  return (
    <>
      <rect
        className="hit-area"
        x={footprint.x - s.x_mm}
        y={footprint.z - s.z_mm}
        width={footprint.width}
        height={footprint.depth}
        rx={150}
        fill={invalid ? '#ffd9ba' : selected ? '#c1ead5' : 'transparent'}
        stroke={selected || invalid ? stroke : 'transparent'}
        strokeDasharray="94 80"
        strokeWidth={28}
      />
      <g transform={`rotate(${s.rotation})`}>
        <rect
          x={-half}
          y={-depth}
          width={s.width_mm}
          height={s.depth_mm}
          rx={room ? 210 : 110}
          fill={fill}
          stroke={stroke}
          strokeWidth={room ? 42 : 31}
          strokeDasharray={s.active ? undefined : '100 60'}
        />
        {room ? (
          <>
            {[-1, 1].map((direction) => {
              const count = direction > 0 ? Math.ceil(s.capacity / 2) : Math.floor(s.capacity / 2)
              return Array.from({ length: count }, (_, i) => (
                <rect
                  key={direction + '-' + i}
                  x={(i - (count - 1) / 2) * 862 - 276}
                  y={direction * 920 - 255}
                  width={552}
                  height={510}
                  rx={143}
                  fill={chair}
                  stroke={selected ? '#aee6ca' : '#72957d'}
                  strokeWidth={20}
                />
              ))
            })}
            <rect
              x={-1360}
              y={-620}
              width={2720}
              height={1240}
              rx={310}
              stroke={stroke}
              strokeWidth={24}
              fill={selected ? '#006750' : '#fff'}
            />
            {s.features.includes('display') && (
              <rect x={-690} y={-depth + 95} width={1380} height={82} rx={40} fill={stroke} />
            )}
          </>
        ) : (
          <>
            <rect x={-309} y={448} width={618} height={481} rx={155} fill={chair} />
            <rect x={-323} y={815} width={646} height={129} rx={55} fill={selected ? '#006750' : '#4b7664'} />
            {s.features.includes('monitor') && (
              <rect
                x={-383}
                y={-depth + 15}
                width={766}
                height={68}
                rx={15}
                fill={selected ? '#ddfff0' : '#325647'}
              />
            )}
          </>
        )}
      </g>
      <text
        x={0}
        y={room ? -95 : 10}
        className="plan-code"
        fill={invalid ? '#9b390e' : selected ? '#fff' : '#244536'}
        fontSize={Math.min(room ? 428 : 326, (room ? 3100 : 1850) / Math.max(3, s.code.length))}
      >
        {s.code || '—'}
      </text>
      {room && (
        <text x={0} y={310} className="plan-code" fill={selected ? '#cdf4df' : '#547162'} fontSize={283}>
          {' '}
          {s.capacity}인
        </text>
      )}
    </>
  )
}

export function FloorPlan({ floor, spaces, selected, errors, fixed, select, update }: Props) {
  const [zoom, setZoom] = useState(false)
  const surface = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const position = (event: PointerEvent) => {
    const svg = surface.current!
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  }
  function moveTo(space: ManagedSpace, x: number, z: number) {
    const rect = box(space)
    const marginX = space.x_mm - rect.x,
      marginZ = space.z_mm - rect.z
    const nextX = bound(x, marginX + 100, floor.width_mm - 100 - rect.width + marginX)
    const nextZ = bound(z, marginZ + 100, floor.depth_mm - 100 - rect.depth + marginZ)
    if (nextX !== space.x_mm || nextZ !== space.z_mm) update(space.id, { x_mm: nextX, z_mm: nextZ })
  }
  function begin(s: ManagedSpace, e: PointerEvent<SVGGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    select(s.id)
    const point = position(e)
    drag.current = { id: s.id, pointer: e.pointerId, x: point.x, z: point.y, fromX: s.x_mm, fromZ: s.z_mm }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const start = drag.current
    if (!start || e.pointerId !== start.pointer) return
    const point = position(e)
    const s = spaces.find((space) => space.id === start.id)!
    moveTo(s, start.fromX + snap(point.x - start.x), start.fromZ + snap(point.y - start.z))
  }
  function keyboard(space: ManagedSpace, e: KeyboardEvent<SVGGElement>) {
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    if (!delta[e.key] && e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    select(space.id)
    if (!delta[e.key]) return
    const [dx, dz] = delta[e.key],
      step = e.shiftKey ? 10 : 50
    moveTo(space, space.x_mm + dx * step, space.z_mm + dz * step)
  }
  const release = () => {
    drag.current = null
  }
  return (
    <>
      <div
        className={'draft-canvas' + (zoom ? ' zoomed' : '')}
        role="group"
        aria-label={floor.name + ' 도면'}
      >
        <svg
          ref={surface}
          viewBox={`-230 -640 ${floor.width_mm + 460} ${floor.depth_mm + 1270}`}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <defs>
            <pattern id="floor-grid" width="500" height="500" patternUnits="userSpaceOnUse">
              <path d="M500 0 H0 V500" fill="none" stroke="#d5e3db" strokeWidth="16" />
            </pattern>
          </defs>
          <rect
            width={floor.width_mm}
            height={floor.depth_mm}
            fill="#fcfdfb"
            rx={140}
            stroke="#b0c5b9"
            strokeWidth={65}
          />
          <rect width={floor.width_mm} height={floor.depth_mm} fill="url(#floor-grid)" rx={140} />
          <rect x={235} y={3980} width={7240} height={7280} fill="#d4e9d6" opacity=".39" rx={202} />
          <rect x={7960} y={3980} width={5260} height={7280} fill="#d1e5e8" opacity=".44" rx={202} />
          <g className="plan-fixed">
            {fixed.map((f, i) =>
              f.label === '화분' ? (
                <g key={i} transform={`translate(${f.x + f.width / 2},${f.z + f.depth / 2})`}>
                  <circle r={349} fill="#e2eee2" stroke="#bccfb8" strokeWidth={20} />
                  {[0, 90, 180, 270].map((n) => (
                    <ellipse
                      key={n}
                      cx={105}
                      cy={0}
                      rx={151}
                      ry={76}
                      fill={n % 180 ? '#6c9d72' : '#97b584'}
                      transform={`rotate(${n + 35})`}
                    />
                  ))}
                </g>
              ) : (
                <rect
                  key={i}
                  x={f.x}
                  y={f.z}
                  width={f.width}
                  height={f.depth}
                  rx={62}
                  fill={f.label === '출입구' ? '#e0ece3' : f.label === '창틀' ? '#c6e3e5' : '#c0d3ca'}
                />
              ),
            )}
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x={i * 2250 + 38} y={80} width={2174} height={115} rx={35} fill="#81bbc0" />
            ))}
            <text x={9000} y={-317}>
              창가 · 18m
            </text>
            <text x={3870} y={4610}>
              조용한 구역
            </text>
            <text x={10485} y={4610}>
              집중 업무
            </text>
            <text x={5450} y={11550}>
              ↑ 출입구
            </text>
          </g>
          {spaces.map((s) => (
            <g
              key={s.id}
              className={'plan-seat' + (s.active ? '' : ' paused')}
              role="button"
              tabIndex={0}
              aria-label={s.code + (s.kind === 'room' ? ' ' + s.capacity + '인' : '') + ' 배치'}
              aria-description={
                (s.active ? '운영 중' : '운영 중지') + (errors.has(s.id) ? ' · ' + errors.get(s.id) : '')
              }
              aria-pressed={selected === s.id}
              aria-invalid={errors.has(s.id)}
              transform={`translate(${s.x_mm},${s.z_mm})`}
              onPointerDown={(e) => begin(s, e)}
              onClick={() => select(s.id)}
              onKeyDown={(e) => keyboard(s, e)}
            >
              <Furniture space={s} selected={selected === s.id} invalid={errors.has(s.id)} />
            </g>
          ))}
        </svg>
      </div>
      <div className="plan-mobile">
        <span>{zoom ? '빈 곳을 밀어 도면을 이동하세요.' : '좌석을 누르거나 아래에서 선택하세요.'}</span>
        <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? (
            <>
              <ZoomOut size={16} />
              전체 보기
            </>
          ) : (
            <>
              <ZoomIn size={16} />
              도면 확대
            </>
          )}
        </button>
      </div>
    </>
  )
}
