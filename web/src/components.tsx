import { isDemo } from './api'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  Monitor,
  PanelTop,
  Plug,
  Projector,
  RefreshCw,
  VolumeX,
  X,
} from 'lucide-react'
import { features, type Feature } from './domain'
import { useView } from './session'

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" width="34" height="34" alt="" />
      SpaceFlow
    </span>
  )
}

export function Dialog({
  title,
  children,
  close,
  variant = '',
}: {
  title: string
  children: ReactNode
  close: () => void
  variant?: string
}) {
  const element = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = element.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={element}
      className={'modal ' + variant}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-body">
        <div className="modal-heading">
          <h2>{title}</h2>
          <button type="button" aria-label="닫기" className="icon-button" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function About({ close }: { close: () => void }) {
  return (
    <Dialog title="SpaceFlow 안내" close={close}>
      <div className="guide">
        <p>성수 라운지는 좌석 22개와 회의실 2개로 구성한 가상의 공유 오피스입니다.</p>
        <h3>예약은 어떻게 하나요?</h3>
        <p>
          회원 계정을 골라 날짜와 시간을 정하고, 배치도나 목록에서 자리를 선택하세요. 운영자가 설정한 영업시간
          안에서 30분 단위로 최대 4시간 예약할 수 있습니다. 다른 회원이 먼저 예약하면 같은 시간에 이용할 수
          있는 공간을 구역, 설비, 직선거리순으로 비교해 드립니다.
        </p>
        <h3>운영 설정은 어떻게 바꾸나요?</h3>
        <p>
          박서연 계정에서 운영 관리로 이동하세요. 공간 설정과 영업시간은 한 번에 검토하고 저장할 수 있습니다.
          공간 변경은 즉시, 영업시간은 선택한 날짜부터 적용됩니다.
        </p>
        {isDemo ? (
          <>
            <h3>체험 모드</h3>
            <p>
              선택한 가상 계정으로 예약을 체험합니다. 예약과 점검, 운영 설정은 이 탭에서만 보이고 새로고침하면
              사라집니다. 새 예약을 확정하기 전 충돌 상황을 재현할 수 있습니다.
            </p>
          </>
        ) : (
          <>
            <h3>로컬 포트폴리오</h3>
            <p>
              같은 서버를 사용하는 계정끼리 예약이 공유됩니다. 새로고침하거나 로그아웃해도 기록이 남습니다.
              개인 정보를 입력하지 마세요.
            </p>
          </>
        )}
        <h3>AI 활용 내역</h3>
        <p>
          기획, 설계, 코드와 테스트 작성, 시연 영상 편집에 OpenAI Codex를 사용했습니다. 첫 화면 일러스트는
          OpenAI 이미지 생성으로, 영상 배경음은 Sound로 제작했습니다. 예약 판정과 대안 정렬은 정해진 규칙에
          따르며 이용 중에 AI를 호출하지 않습니다.
        </p>
        <button className="primary full" onClick={close}>
          확인
        </button>
      </div>
    </Dialog>
  )
}

export function Footer({ info }: { info: () => void }) {
  return (
    <footer className="foot">
      <span>
        SpaceFlow <span className="foot-sep">·</span>{' '}
        {isDemo ? (
          <a href="/portfolio/" target="_blank" rel="noopener" className="portfolio-link">
            프로젝트 소개 <ArrowUpRight size={13} />
          </a>
        ) : (
          '개인 포트폴리오'
        )}
      </span>
      <button onClick={info}>
        AI 활용 안내 <ArrowUpRight size={14} />
      </button>
    </footer>
  )
}

export function Problem({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div className="problem" role="alert">
      <AlertCircle size={18} />
      <span>{error.message}</span>
      {retry && (
        <button type="button" onClick={retry}>
          <RefreshCw size={15} />
          다시 시도
        </button>
      )}
    </div>
  )
}

export function Loading({ label = '공간을 불러오고 있어요' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {label}
    </div>
  )
}

export function Amenities({ items }: { items: Feature[] }) {
  const icons = { power: Plug, window: PanelTop, monitor: Monitor, display: Projector, quiet: VolumeX }
  return (
    <div className="amenities">
      {items.map((f) => {
        const Icon = icons[f]
        return (
          <span key={f}>
            <Icon size={17} />
            {features[f]}
          </span>
        )
      })}
    </div>
  )
}

export function Toast() {
  const { notice, set } = useView()
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => set({ notice: '' }), 4500)
    return () => clearTimeout(timer)
  }, [notice, set])
  return notice ? (
    <div role="status" className="toast">
      {notice}
      <button aria-label="안내 닫기" onClick={() => set({ notice: '' })}>
        <X size={16} />
      </button>
    </div>
  ) : null
}
