import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, isDemo, onSessionEnd } from './api'
import { SignIn } from './SignIn'
import { About, Footer, Loading, Problem, Toast } from './components'
import { pathTab, useView } from './session'
import type { Member } from './domain'
import { Workplace } from './Workplace'

export function App() {
  const client = useQueryClient()
  const [info, setInfo] = useState(false)
  const session = useQuery({
    queryKey: ['session'],
    queryFn: ({ signal }) => api.session(signal),
    staleTime: 120000,
  })
  const { set, go, reset } = useView()
  function signOut(message = '') {
    client.cancelQueries()
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
    client.setQueryData(['session'], null)
    history.replaceState(null, '', '/')
    reset()
    set({ notice: message })
  }
  function signedIn(user: Member) {
    client.setQueryData(['session'], user)
    go(user.role === 'operator' ? 'admin' : 'explore', true)
  }
  useEffect(() => {
    onSessionEnd(() => signOut('세션이 만료됐습니다. 다시 로그인해 주세요.'))
    const handle = () => set({ tab: pathTab() })
    window.addEventListener('popstate', handle)
    return () => {
      window.removeEventListener('popstate', handle)
      onSessionEnd(() => {})
    }
  })
  const help = () => setInfo(true)

  if (session.isPending) return <Loading label="SpaceFlow를 여는 중입니다" />
  if (session.error && !session.data)
    return (
      <main className="loading">
        <Problem error={session.error} retry={() => session.refetch()} />
      </main>
    )

  return (
    <div className={'app ' + (session.data ? 'workspace' : 'entry-wrap')}>
      {isDemo && (
        <div className="demo-ribbon" role="note">
          <b>체험 모드</b>
          <span>이 탭의 가상 데이터입니다. 새로고침하면 초기화됩니다.</span>
        </div>
      )}
      {session.data ? (
        <Workplace key={session.data.id} member={session.data} signOut={signOut} help={help} />
      ) : (
        <SignIn signedIn={signedIn} help={help} />
      )}
      <Footer info={help} />
      {info && <About close={() => setInfo(false)} />}
      <Toast />
    </div>
  )
}
