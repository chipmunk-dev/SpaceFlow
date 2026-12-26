import { create } from 'zustand'
import type { Booking, Feature, Mode, Selection, Zone } from './domain'

export type Tab = 'explore' | 'me' | 'admin'
export const pathTab = (): Tab =>
  location.pathname === '/me' ? 'me' : location.pathname === '/admin' ? 'admin' : 'explore'

type View = {
  tab: Tab
  mode: Mode
  choice: Selection | null
  editing: Booking | null
  zone: Zone | 'all'
  equipment: Feature[]
  notice: string
  go: (tab: Tab, replace?: boolean) => void
  set: (next: Partial<Omit<View, 'go' | 'set' | 'reset'>>) => void
  reset: () => void
}

const initial = () => ({
  tab: pathTab(),
  mode: (window.matchMedia('(max-width: 850px)').matches ? 'list' : 'map') as Mode,
  choice: null,
  editing: null,
  zone: 'all' as const,
  equipment: [],
  notice: '',
})

export const useView = create<View>((set) => ({
  ...initial(),
  set: (next) => set(next),
  go: (tab, replace = false) => {
    if (location.pathname !== '/' + tab) {
      if (replace) history.replaceState(null, '', '/' + tab)
      else history.pushState(null, '', '/' + tab)
    }
    set({ tab })
    window.scrollTo({ top: 0 })
  },
  reset: () => set(initial()),
}))
