import { Suspense, useCallback, useMemo, useState } from 'react'
import { Box, Check, Grid2X2, MousePointer2, RotateCw, Undo2 } from 'lucide-react'
import { features, zones, type Feature, type Floor, type Status } from './domain'
import { FloorPlan } from './FloorPlan'
import { Loading } from './components'
import { MapGuard, RoomMap } from './SpaceBoard'
import { sameSpace, type ManagedSpace, type Settings } from './management'

type Props = {
  floor: Floor
  settings: Settings
  spaces: ManagedSpace[]
  errors: Map<number, string>
  selected: number
  select: (id: number) => void
  update: (id: number, patch: Partial<ManagedSpace>) => void
}

export function LayoutEditor({ floor, settings, spaces, errors, selected, select, update }: Props) {
  const [preview, setPreview] = useState(false)
  const [fallback, setFallback] = useState(false)
  const fallbackPlan = useCallback(() => {
    setFallback(true)
    setPreview(false)
  }, [])
  const current = spaces.find((s) => s.id === selected) ?? spaces[0]
  const original = settings.resources.find((s) => s.id === current.id)!
  const active = useMemo(() => spaces.filter((s) => s.active), [spaces])
  const edit = (changes: Partial<ManagedSpace>) => update(current.id, changes)
  const toggle = (f: Feature) =>
    edit({
      features: current.features.includes(f)
        ? current.features.filter((item) => item !== f)
        : [...current.features, f],
    })
  const status = useMemo(() => new Map<number, Status>(active.map((s) => [s.id, 'available'])), [active])
  const changed = !sameSpace(original, current)
  return (
    <div className="layout-editor">
      <section className="panel plan-panel">
        <header className="plan-title">
          <div>
            <h2>
              {floor.name} <span>{floor.level}</span>
            </h2>
            <p>
              운영 {active.length}개 · 중지 {spaces.length - active.length}개
            </p>
          </div>
          <div className="view-switch" role="group" aria-label="설정 미리보기">
            <button aria-pressed={!preview} onClick={() => setPreview(false)}>
              <Grid2X2 size={16} />
              도면 편집
            </button>
            <button
              aria-pressed={preview}
              onClick={() => {
                setFallback(false)
                setPreview(true)
              }}
            >
              <Box size={17} />
              3D 미리보기
            </button>
          </div>
        </header>
        {preview ? (
          <MapGuard fallback={fallbackPlan}>
            <Suspense fallback={<Loading label="3D 미리보기를 준비하고 있어요" />}>
              <RoomMap
                preview
                all={active}
                spaces={active}
                status={status}
                width={floor.width_mm / 1000}
                depth={floor.depth_mm / 1000}
                selected={selected}
                pick={select}
                fallback={fallbackPlan}
              />
            </Suspense>
          </MapGuard>
        ) : (
          <FloorPlan
            floor={floor}
            spaces={spaces}
            fixed={settings.fixed}
            selected={current.id}
            errors={errors}
            select={select}
            update={update}
          />
        )}
        <div className="plan-caption">
          <MousePointer2 size={16} />
          <span>
            {fallback
              ? '3D 미리보기를 사용할 수 없어 편집 도면을 유지합니다.'
              : preview
                ? '회원에게 보일 배치만 표시합니다. 운영 중지 공간과 시간별 예약 상태는 표시하지 않습니다.'
                : '드래그나 방향키로 5cm씩 이동합니다. Shift와 방향키를 함께 누르면 1cm씩 이동합니다.'}
          </span>
        </div>
      </section>
      <aside className="panel space-form" aria-label="선택한 공간 편집">
        <div className="edit-field-head">
          <span>편집할 공간</span>
          <button className="reset-seat" onClick={() => edit(original)} disabled={!changed}>
            <Undo2 size={15} />이 공간 복원
          </button>
        </div>
        <select
          aria-label="편집할 공간"
          className="space-target"
          value={current.id}
          onChange={(e) => select(Number(e.target.value))}
        >
          {spaces.map((s) => (
            <option value={s.id} key={s.id}>
              {s.code || '코드 미입력'} · {zones[s.zone]}
              {s.active ? '' : ' · 중지'}
            </option>
          ))}
        </select>
        <div className="field-two">
          <label>
            공간 코드
            <input
              aria-label="공간 코드"
              maxLength={8}
              autoComplete="off"
              value={current.code}
              onChange={(e) => edit({ code: e.target.value.toUpperCase() })}
            />
          </label>
          <label>
            정원
            <select
              aria-label="공간 정원"
              disabled={current.kind === 'desk'}
              value={current.capacity}
              onChange={(e) => edit({ capacity: Number(e.target.value) })}
            >
              {(current.kind === 'desk' ? [1] : [1, 2, 3, 4, 5, 6]).map((n) => (
                <option key={n} value={n}>
                  {n}명
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="field-two">
          {(['x_mm', 'z_mm'] as const).map((field, i) => (
            <label key={field}>
              {i ? '세로 Z' : '가로 X'}
              <div className="unit-input">
                <input
                  type="number"
                  aria-label={i ? '세로 좌표' : '가로 좌표'}
                  min={0}
                  max={i ? floor.depth_mm : floor.width_mm}
                  step={1}
                  value={current[field] || ''}
                  onChange={(e) => edit({ [field]: Number(e.target.value) })}
                />
                <span>mm</span>
              </div>
            </label>
          ))}
        </div>
        <div className="rotate-field">
          <span>
            <RotateCw size={17} />
            회전
          </span>
          <div className="choice-row" role="group" aria-label="회전 각도">
            {[0, 90, 180, 270].map((angle) => (
              <button
                key={angle}
                aria-pressed={current.rotation === angle}
                onClick={() => edit({ rotation: angle })}
              >
                {angle}°
              </button>
            ))}
          </div>
        </div>
        {errors.has(current.id) && (
          <p className="setting-alert" role="alert">
            {errors.get(current.id)}
          </p>
        )}
        <div className="gear-options">
          <h3>공간 설비와 특징</h3>
          <div>
            {(Object.keys(features) as Feature[]).map((item) => (
              <button key={item} aria-pressed={current.features.includes(item)} onClick={() => toggle(item)}>
                <span>{current.features.includes(item) && <Check size={13} strokeWidth={3} />}</span>
                {features[item]}
              </button>
            ))}
          </div>
        </div>
        <div className="active-setting">
          <div>
            <b>예약 허용</b>
            <p>{current.active ? '회원이 예약할 수 있습니다.' : '회원에게 이 공간을 숨깁니다.'}</p>
          </div>
          <Switch
            label="예약 허용"
            checked={current.active}
            onChange={() => edit({ active: !current.active })}
          />
        </div>
      </aside>
    </div>
  )
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onChange}
      className="toggle-switch"
    >
      <span />
    </button>
  )
}
