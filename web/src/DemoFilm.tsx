import { Download, Film, Play, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from './components'
import cues from '../portfolio/spaceflow.ko.vtt?raw'

// The authored VTT contains numbered, single-language cues. Keep the
// screen-reader transcript available even when the MP4 fails to load.
function readTranscript() {
  return cues
    .trim()
    .split(/\r?\n\r?\n/)
    .slice(1)
    .map((cue) => {
      const [, range, ...text] = cue.split(/\r?\n/)
      return { time: range.slice(4, 8), text: text.join(' ') }
    })
}

const path = '/media/spaceflow.mp4'
const chapters = [
  [0, '공간 탐색'],
  [20, '동시 예약'],
  [35, '대안 선택'],
  [45, '운영 관리'],
  [56, '검증 결과'],
] as const

function videoLink() {
  return new URLSearchParams(location.search).get('video') === '1'
}

export function DemoFilm() {
  const [open, setOpen] = useState(videoLink)
  const trigger = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) trigger.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])
  useEffect(() => {
    const sync = () => setOpen(videoLink())
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  function show() {
    const url = new URL(location.href)
    url.searchParams.set('video', '1')
    history.pushState({ fromSpaceFlow: true }, '', url)
    setOpen(true)
  }

  function close() {
    if (history.state?.fromSpaceFlow) history.back()
    else {
      const url = new URL(location.href)
      url.searchParams.delete('video')
      history.replaceState(null, '', url)
    }
    setOpen(false)
  }

  return (
    <>
      <button
        ref={trigger}
        className="film-link"
        onClick={show}
        aria-haspopup="dialog"
        aria-label="시연 영상 1:00 보기"
      >
        <Play fill="currentColor" size={15} aria-hidden="true" />
        시연 영상 <span>1:00</span>
      </button>
      {open && <FilmPlayer close={close} />}
    </>
  )
}

function FilmPlayer({ close }: { close: () => void }) {
  const [transcript] = useState(readTranscript)
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [playing, setPlaying] = useState(0)
  const player = useRef<HTMLVideoElement>(null)

  // Workers Static Assets may reply 200 to a Range request. Seek in the
  // small same-origin blob, and release its memory when the dialog closes.
  useEffect(() => {
    const controller = new AbortController()
    let local = ''
    async function load() {
      try {
        const response = await fetch(path, { signal: controller.signal, credentials: 'omit' })
        if (!response.ok || !response.headers.get('content-type')?.startsWith('video/mp4')) throw new Error()
        const file = await response.blob()
        if (controller.signal.aborted) return
        if (!file.size || file.size >= 5 * 1024 * 1024) throw new Error()
        local = URL.createObjectURL(file)
        setSrc(local)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => {
      controller.abort()
      if (local) URL.revokeObjectURL(local)
    }
  }, [attempt])

  function jump(second: number) {
    const node = player.current
    if (!node) return
    node.currentTime = second
    void node.play().catch(() => node.focus())
  }

  function retry() {
    setFailed(false)
    setPlaying(0)
    setSrc('')
    setAttempt((n) => n + 1)
  }
  return (
    <Dialog title="SpaceFlow 시연 영상" close={close} variant="film-dialog">
      <div className="film-frame">
        {failed ? (
          <div className="film-fallback" role="alert">
            <Film size={32} aria-hidden="true" />
            <p>영상을 재생할 수 없습니다. 파일을 내려받아 보세요.</p>
            <button type="button" onClick={retry}>
              <RotateCw size={16} />
              다시 불러오기
            </button>
          </div>
        ) : src ? (
          <video
            ref={player}
            src={src}
            poster="/media/poster.webp"
            playsInline
            controls
            preload="auto"
            aria-label="SpaceFlow 1분 시연, 한국어 자막 포함"
            onTimeUpdate={(event) => {
              const second = event.currentTarget.currentTime
              setPlaying(chapters.findLast(([start]) => start <= second)?.[0] ?? 0)
            }}
            onError={() => setFailed(true)}
          >
            <track src="/media/spaceflow.ko.vtt" kind="descriptions" srcLang="ko" label="한국어 화면 설명" />
          </video>
        ) : (
          <div className="film-loading" role="status">
            영상을 불러오는 중입니다
          </div>
        )}
      </div>
      <nav className="film-chapters" aria-label="영상 구간">
        {chapters.map(([time, label]) => (
          <button
            key={time}
            onClick={() => jump(time)}
            disabled={!src || failed}
            aria-current={time === playing ? 'step' : undefined}
          >
            <span>0:{String(time).padStart(2, '0')}</span> {label}
          </button>
        ))}
      </nav>
      <div className="film-notes">
        <p>
          로컬 PHP·MySQL 서버에서 두 회원이 동시에 예약한 장면입니다. 공개 체험판은 이 탭에서만 동작합니다.
        </p>
      </div>
      <div className="film-files">
        <details>
          <summary>영상 내용 읽기</summary>
          <ol>
            {transcript.map(({ time, text }) => (
              <li key={time}>
                <span>{time}</span>
                {text}
              </li>
            ))}
          </ol>
        </details>
        <a href={failed ? path : src || path} download="SpaceFlow-v1.0.mp4">
          <Download size={16} aria-hidden="true" /> 영상 저장
        </a>
      </div>
    </Dialog>
  )
}
