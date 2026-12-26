import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { Check, Expand, Layers2, Minus, Plus } from 'lucide-react'
import type { MapProps } from './SpaceBoard'
import { LoungeModel } from './LoungeModel'
import { seatLabel, zones } from './domain'
import { clampPan, projection, type Frame, type CameraView } from './projection'
import './map.css'

type SceneProps = MapProps & { cameraView: ReturnType<typeof projection> }

function Scene({ width, depth, all, spaces, status, selected, pick, cameraView, fallback }: SceneProps) {
  const { camera, gl, invalidate, size } = useThree()
  const room = useMemo(() => new LoungeModel(all, width, depth), [width, depth, all])
  const visible = useMemo(() => new Set(spaces.map((s) => s.id)), [spaces])
  useEffect(() => () => room.dispose(), [room])
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', fallback)
    return () => canvas.removeEventListener('webglcontextlost', fallback)
  }, [gl, fallback])

  useLayoutEffect(() => {
    camera.position.set(...cameraView.eye)
    camera.lookAt(...cameraView.target)
    camera.zoom = cameraView.scale
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    invalidate()
  }, [camera, cameraView, invalidate, size.width, size.height])

  useLayoutEffect(() => {
    room.paint(visible, status, selected)
    invalidate()
  }, [room, visible, status, selected, invalidate])

  function select(event: ThreeEvent<MouseEvent>) {
    if (event.instanceId === undefined || event.delta > 5) return
    const id = event.object.userData.spaces?.[event.instanceId]
    if (!visible.has(id)) return
    event.stopPropagation()
    pick(id)
  }

  return (
    <>
      <hemisphereLight color="#fffdf6" groundColor="#e3eee7" intensity={1.62} />
      <directionalLight
        position={[-5, 12, -6]}
        color="#fff7e8"
        intensity={1.63}
        castShadow
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={0.25}
        shadow-camera-far={38}
        shadow-normalBias={0.028}
        shadow-bias={-0.00035}
      />
      <directionalLight position={[1, 5, 11]} color="#f4fdff" intensity={0.62} />
      <primitive object={room.root} dispose={null} onClick={select} />
    </>
  )
}

const home: CameraView = { zoom: 1, offset: { x: 0, y: 0 }, overhead: false }

function supportsWebGL() {
  if (!window.WebGL2RenderingContext) return false
  try {
    const probe = document.createElement('canvas').getContext('webgl2')
    if (!probe) return false
    probe.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function Unsupported({ fallback }: Pick<MapProps, 'fallback'>) {
  useEffect(fallback, [fallback])
  return null
}

export default function RoomMap(props: MapProps) {
  const { spaces, selected, status, pick, fallback, width, depth } = props
  const [usable] = useState(supportsWebGL)
  const viewport = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<Frame>({ width: 0, height: 0 })
  const [view, setView] = useState<CameraView>(home)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const cameraView = useMemo(() => projection({ width, depth }, frame, view), [width, depth, frame, view])
  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight }
      setFrame(next)
      setView((v) => ({ ...v, offset: clampPan(v.offset, next, v.zoom) }))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const focus = useCallback(
    (id: number | undefined, zoom: number) => {
      const space = spaces.find((s) => s.id === id)
      const normalized = projection({ width, depth }, frame, { ...home, zoom, overhead: view.overhead })
      const point = space ? normalized.locate(space, 1) : { x: frame.width / 2, y: frame.height / 2 }
      const offset = clampPan({ x: frame.width / 2 - point.x, y: frame.height / 2 - point.y }, frame, zoom)
      setView({ zoom, offset, overhead: view.overhead })
    },
    [frame, width, depth, spaces, view.overhead],
  )

  const select = useCallback(
    (id: number) => {
      pick(id)
      if (view.zoom > 1) focus(id, view.zoom)
    },
    [pick, focus, view.zoom],
  )

  function beginDrag(e: PointerEvent<HTMLDivElement>) {
    if (view.zoom <= 1 || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return
    drag.current = { id: e.pointerId, x: e.clientX - view.offset.x, y: e.clientY - view.offset.y }
  }
  function pan(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || start.id !== e.pointerId) return
    const next = { x: e.clientX - start.x, y: e.clientY - start.y }
    if (!e.currentTarget.hasPointerCapture(start.id)) {
      if (Math.hypot(next.x - view.offset.x, next.y - view.offset.y) < 5) return
      e.currentTarget.setPointerCapture(start.id)
    }
    setView({ ...view, offset: clampPan(next, frame, view.zoom) })
  }
  const release = () => {
    drag.current = null
  }

  if (!usable) return <Unsupported fallback={fallback} />
  return (
    <div className="floor-frame">
      <div
        className={'floor-scene' + (view.zoom > 1 ? ' draggable' : '')}
        ref={viewport}
        onPointerDown={beginDrag}
        onPointerMove={pan}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        {frame.width > 0 && (
          <>
            <Canvas
              flat
              orthographic
              frameloop="demand"
              shadows="percentage"
              dpr={[1, 1.6]}
              camera={{ near: 0.1, far: 125 }}
              gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
              fallback="3D 배치도를 사용할 수 없습니다."
            >
              <Scene {...props} pick={select} cameraView={cameraView} />
            </Canvas>
            {spaces.map((space) => {
              const state = status.get(space.id)
              const label = props.preview
                ? space.code + ' ' + zones[space.zone] + ' 배치 미리보기'
                : seatLabel(space, state)
              const { x, y } = cameraView.locate(space)
              const active = selected === space.id
              if (x < 19 || x > frame.width - 19 || y < 10 || y > frame.height - 10) return null
              return (
                <button
                  className={'marker ' + (state ?? '')}
                  key={space.id}
                  style={{ left: x, top: y }}
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  onClick={() => select(space.id)}
                >
                  {state === 'taken' ? (
                    <span>×</span>
                  ) : state === 'blocked' ? (
                    <span>!</span>
                  ) : active || state === 'mine' ? (
                    <Check size={12} strokeWidth={3} />
                  ) : null}
                  {space.code}
                </button>
              )
            })}
          </>
        )}
      </div>
      <div className="map-tools" role="group" aria-label="배치도 조작">
        <button onClick={() => setView(home)} title="전체 보기" aria-label="전체 보기">
          <Expand size={16} />
        </button>
        <button
          aria-pressed={view.overhead}
          onClick={() => setView({ ...home, overhead: !view.overhead })}
          title="위에서 보기"
          aria-label="위에서 보기"
        >
          <Layers2 size={16} />
        </button>
        <i />
        <button
          onClick={() => focus(selected, Math.max(1, view.zoom - 0.45))}
          disabled={view.zoom <= 1}
          title="축소"
          aria-label="축소"
        >
          <Minus size={16} />
        </button>
        <button
          onClick={() => focus(selected, Math.min(2.8, view.zoom + 0.45))}
          disabled={view.zoom >= 2.8}
          title="확대"
          aria-label="확대"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}
