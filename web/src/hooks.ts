import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './api'

export function useMobile() {
  const query = '(max-width: 850px)'
  const [mobile, setMobile] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const target = matchMedia(query)
    const handle = () => setMobile(target.matches)
    target.addEventListener('change', handle)
    return () => target.removeEventListener('change', handle)
  }, [])
  return mobile
}

export function useFloor() {
  return useQuery({
    queryKey: ['work', 'floor'],
    queryFn: ({ signal }) => api.floor(signal),
    refetchInterval: 30000,
    refetchOnWindowFocus: 'always',
    staleTime: 10000,
  })
}

export function useRefresh() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ['work'] })
}

export function retryWrite(count: number, error: Error) {
  return count < 1 && error instanceof ApiError && (error.status === 0 || error.status === 503)
}
