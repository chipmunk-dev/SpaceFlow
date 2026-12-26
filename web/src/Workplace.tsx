import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, CircleHelp, LogOut, PanelsTopLeft, Ticket } from 'lucide-react'
import { api, isDemo } from './api'
import type { Member } from './domain'
import { Brand, Dialog, Loading, Problem } from './components'
import { useView, type Tab } from './session'
import { useFloor } from './hooks'
import { Explore } from './Explore'
import { MyBookings } from './MyBookings'
import { Operations } from './Operations'
import './workplace.css'

type Props = { member: Member; signOut: () => void; help: () => void }

export function Workplace({ member, signOut, help }: Props) {
  const operator = member.role === 'operator'
  const { tab, go, set } = useView()
  const [menu, setMenu] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const menuRoot = useRef<HTMLDivElement>(null)
  const floor = useFloor()
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => signOut(),
    onError: (e) => set({ notice: e.message }),
  })

  useEffect(() => {
    if ((operator && tab === 'me') || (!operator && tab === 'admin') || location.pathname !== '/' + tab)
      go('explore', true)
    document.title =
      (tab === 'explore' ? '성수 라운지' : tab === 'me' ? '내 예약' : '운영 관리') + ' · SpaceFlow'
  }, [tab, go, operator])

  useEffect(() => {
    if (!menu) return
    const outside = (event: PointerEvent) => {
      if (!menuRoot.current?.contains(event.target as Node)) setMenu(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])

  function navigation(value: Tab) {
    return {
      onClick: () => {
        setMenu(false)
        go(value)
      },
      'aria-current': tab === value ? ('page' as const) : undefined,
    }
  }

  return (
    <>
      <header className="app-header">
        <div className="wrap topbar">
          <button
            type="button"
            className="brand-button"
            onClick={() => go('explore')}
            aria-label="SpaceFlow 홈"
          >
            <Brand />
          </button>
          <nav aria-label="주 메뉴">
            <button {...navigation('explore')}>
              <PanelsTopLeft size={17} />
              {operator ? '공간 보기' : '공간 예약'}
            </button>
            {operator ? (
              <button {...navigation('admin')}>
                <CalendarDays size={17} />
                운영 관리
              </button>
            ) : (
              <button {...navigation('me')}>
                <Ticket size={18} />내 예약
              </button>
            )}
          </nav>
          <div className="profile" ref={menuRoot}>
            <button
              className="profile-toggle"
              aria-label={member.name + ' 계정'}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <span
                aria-hidden="true"
                className={'avatar ' + member.email.split('@')[0]}
                data-initial={member.name[0]}
              />
              <span>{member.name}</span>
              <ChevronDown size={16} />
            </button>
            {menu && (
              <div className="account-pane">
                <strong>
                  {member.name} · {operator ? '운영자' : '회원'}
                </strong>
                <small>{member.email}</small>
                <button
                  onClick={() => {
                    setMenu(false)
                    help()
                  }}
                >
                  <CircleHelp size={17} />
                  이용 안내
                </button>
                <button
                  onClick={() => {
                    setMenu(false)
                    if (dirty) setConfirmLogout(true)
                    else logout.mutate()
                  }}
                  disabled={logout.isPending}
                >
                  <LogOut size={17} />
                  {isDemo ? '체험 계정 전환' : '로그아웃'}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="wrap workmain">
        {floor.isPending && <Loading />}
        {floor.error && <Problem error={floor.error} retry={() => floor.refetch()} />}
        {floor.data && tab === 'explore' && <Explore member={member} floor={floor.data} />}
        {tab === 'me' && !operator && <MyBookings member={member} floor={floor.data} />}
        {(tab === 'admin' || dirty) && operator && floor.data && (
          <div hidden={tab !== 'admin'}>
            <Operations visible={tab === 'admin'} floor={floor.data} notifyDirty={setDirty} />
          </div>
        )}
        {confirmLogout && (
          <Dialog title="저장하지 않고 나갈까요?" close={() => setConfirmLogout(false)}>
            <p className="fineprint">작성 중인 공간 설정과 영업시간이 사라집니다.</p>
            <div className="modal-buttons">
              <button className="secondary" onClick={() => setConfirmLogout(false)}>
                계속 편집
              </button>
              <button
                className="danger"
                onClick={() => {
                  setConfirmLogout(false)
                  logout.mutate()
                }}
              >
                저장하지 않고 나가기
              </button>
            </div>
          </Dialog>
        )}
      </main>
    </>
  )
}
