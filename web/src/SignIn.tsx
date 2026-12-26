import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MapPin,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api, isDemo } from './api'
import { DemoFilm } from './DemoFilm'
import './film.css'
import { Brand, Problem } from './components'
import type { Member } from './domain'

const people = [
  { id: 'minji', name: '김민지', role: '회원', label: '좌석과 회의실 예약' },
  { id: 'hyunwoo', name: '이현우', role: '회원', label: '같은 공간의 다른 회원' },
  { id: 'seoyeon', name: '박서연', role: '운영자', label: '공간 설정과 예약 관리' },
]

export function SignIn({ signedIn, help }: { signedIn: (user: Member) => void; help: () => void }) {
  const [profile, setProfile] = useState(people[0])
  const [manual, setManual] = useState(false)
  const [visible, setVisible] = useState(false)
  const login = useMutation({ mutationFn: api.login, onSuccess: signedIn })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (manual)
      login.mutate({ email: String(fields.get('email')).trim(), password: String(fields.get('password')) })
    else login.mutate({ profile: profile.id })
  }
  function toggle() {
    setManual((x) => !x)
    login.reset()
  }

  return (
    <>
      <header className="login-nav">
        <Brand />
        <div className={isDemo ? 'login-actions' : undefined}>
          {isDemo && (
            <a className="intro-link" href="/portfolio/">
              프로젝트 소개
            </a>
          )}
          {isDemo && <DemoFilm />}
          <button className="help-link" onClick={help}>
            <CircleHelp size={18} />
            <span className="help-label">이용 안내</span>
          </button>
        </div>
      </header>
      <main className="entry">
        <section className="intro">
          <div className="intro-title">
            <p>
              <MapPin size={16} />
              성수 라운지 <span>1F</span>
            </p>
            <h1>오늘은 어디에서 일할까요?</h1>
            <p>창가의 한 자리부터 팀을 위한 회의실까지, 공간을 보고 직접 골라보세요.</p>
          </div>
          <div className="lounge-art">
            <img
              src="/lounge.webp"
              width="1536"
              height="1024"
              fetchPriority="high"
              alt="큰 창문을 따라 책상과 유리 회의실이 놓인 라운지 일러스트"
            />
          </div>
        </section>
        <section className="sign-card" aria-labelledby="signin-title">
          <h2 id="signin-title">{manual ? '이메일 로그인' : '체험 계정 선택'}</h2>
          <p>{manual ? '로컬 계정의 이메일과 비밀번호를 입력하세요.' : '원하는 계정으로 바로 시작하세요.'}</p>
          <form onSubmit={submit}>
            {!manual ? (
              <fieldset className="people">
                <legend className="sr-only">체험 계정</legend>
                {people.map((person) => (
                  <label
                    key={person.id}
                    className={'person ' + (profile.id === person.id ? 'is-current' : '')}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      name="profile"
                      value={person.id}
                      checked={person.id === profile.id}
                      onChange={() => {
                        login.reset()
                        setProfile(person)
                      }}
                      disabled={login.isPending}
                    />
                    <span aria-hidden="true" className={'avatar ' + person.id}>
                      {person.name.slice(0, 1)}
                    </span>
                    <span className="who">
                      <span>
                        <b>{person.name}</b>
                        <small>{person.role}</small>
                      </span>
                      <span>{person.label}</span>
                    </span>
                    <span className="check">
                      {profile.id === person.id && <Check size={14} strokeWidth={3} />}
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <div className="credentials">
                <label>
                  이메일
                  <span className="input-wrap">
                    <Mail />
                    <input
                      required
                      autoComplete="username"
                      type="email"
                      name="email"
                      defaultValue={profile.id + '@spaceflow.test'}
                    />
                  </span>
                </label>
                <label>
                  비밀번호
                  <span className="input-wrap">
                    <LockKeyhole />
                    <input
                      required
                      autoComplete="current-password"
                      type={visible ? 'text' : 'password'}
                      name="password"
                    />
                    <button
                      type="button"
                      aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'}
                      onClick={() => setVisible((x) => !x)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </button>
                  </span>
                </label>
              </div>
            )}
            {login.error && <Problem error={login.error} />}
            <button type="submit" className="primary full" disabled={login.isPending}>
              {login.isPending
                ? '로그인 중…'
                : manual
                  ? '로그인'
                  : profile.name + (profile.id === 'seoyeon' ? '으로' : '로') + ' 시작하기'}
              <ArrowRight size={19} />
            </button>
            {!isDemo && (
              <button type="button" className="text-button full" disabled={login.isPending} onClick={toggle}>
                {manual ? (
                  <>
                    <ArrowLeft size={16} />
                    체험 계정 선택으로 돌아가기
                  </>
                ) : (
                  <>
                    이메일로 로그인
                    <ChevronRight size={15} />
                  </>
                )}
              </button>
            )}
            {isDemo && <p className="demo-hint">실제 예약과 개인 정보 저장 없이 체험할 수 있어요.</p>}
          </form>
        </section>
      </main>
    </>
  )
}
