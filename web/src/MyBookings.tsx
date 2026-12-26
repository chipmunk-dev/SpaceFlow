import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Ticket } from 'lucide-react'
import { api } from './api'
import { Dialog, Loading, Problem } from './components'
import {
  bookingStates,
  dateText,
  hoursText,
  lengthText,
  slotFor,
  zones,
  type Booking,
  type BookingState,
  type Member,
  type Floor,
} from './domain'
import { SpaceArt } from './SpaceArt'
import { retryWrite, useRefresh } from './hooks'
import { useView } from './session'

export function MyBookings({ member, floor }: { member: Member; floor?: Floor }) {
  const [status, setStatus] = useState<BookingState | undefined>()
  const [page, setPage] = useState(1)
  const [confirm, setConfirm] = useState<{ booking: Booking; key: string } | null>(null)
  const { go, set } = useView()
  const refresh = useRefresh()
  const list = useQuery({
    queryKey: ['work', 'bookings', member.id, page, status],
    queryFn: ({ signal }) => api.bookings(page, status, signal),
    refetchInterval: 30000,
    refetchOnMount: 'always',
  })
  const cancel = useMutation({
    mutationFn: ({ booking, key }: NonNullable<typeof confirm>) => api.cancel(booking, key),
    retry: retryWrite,
    onSuccess: (booking) => {
      setConfirm(null)
      set({ notice: booking.code + ' 예약을 취소했습니다.', editing: null })
      void refresh()
    },
    onError: () => void refresh(),
  })

  useEffect(() => {
    if (list.data && page > list.data.meta.last_page) setPage(list.data.meta.last_page)
  }, [list.data, page])

  function edit(booking: Booking) {
    set({
      editing: booking,
      choice: { ...slotFor(booking), space: booking.resource_id, party: booking.party_size },
      zone: 'all',
      equipment: [],
    })
    go('explore')
  }

  function explore() {
    set({ editing: null })
    go('explore')
  }

  return (
    <>
      <div className="work-head">
        <div>
          <h1>내 예약</h1>
          <p>예정된 예약은 시작 전까지 변경하거나 취소할 수 있습니다.</p>
        </div>
        <button className="primary add-space" onClick={explore}>
          <Plus size={18} />
          공간 예약
        </button>
      </div>
      <section className="panel booking-history" aria-label="예약 내역">
        <div className="zone-group history-tabs">
          {([undefined, 'upcoming', 'active', 'completed', 'cancelled'] as const).map((v) => (
            <button
              key={v ?? 'all'}
              aria-pressed={v === status}
              onClick={() => {
                setStatus(v)
                setPage(1)
              }}
            >
              {v ? bookingStates[v] : '전체'}
            </button>
          ))}
        </div>
        {list.isPending && <Loading label="예약 내역을 확인하고 있어요" />}
        {list.error && <Problem error={list.error} retry={() => list.refetch()} />}
        {list.data && !list.data.data.length && (
          <div className="empty">
            <Ticket />
            <h3>{status ? '해당하는 예약이 없습니다' : '아직 예약한 공간이 없습니다'}</h3>
            <p>성수 라운지의 빈 좌석과 회의실을 확인해 보세요.</p>
            <button className="secondary" onClick={explore}>
              공간 둘러보기
              <ChevronRight size={16} />
            </button>
          </div>
        )}
        {list.data?.data.map((booking) => {
          const slot = slotFor(booking)
          return (
            <article key={booking.id} className={'booking-row ' + booking.status}>
              <SpaceArt
                compact
                space={
                  floor?.resources.find((s) => s.id === booking.resource_id) ?? {
                    zone: booking.zone,
                    capacity: booking.party_size,
                  }
                }
              />
              <div className="row-data">
                <div className="row-head">
                  <h2>{booking.code}</h2>
                  <span>
                    {zones[booking.zone]} · {booking.party_size}인
                  </span>
                  <span className={'pill ' + booking.status}>{bookingStates[booking.status]}</span>
                </div>
                <div className="row-time">
                  <span>
                    <CalendarDays size={16} />
                    {dateText(slot.date)}
                  </span>
                  <span>
                    <Clock3 size={16} />
                    {hoursText(slot)} · {lengthText(slot.duration)}
                  </span>
                </div>
              </div>
              {booking.status === 'upcoming' && (
                <div className="row-actions">
                  <button className="outline" onClick={() => edit(booking)}>
                    변경
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      cancel.reset()
                      setConfirm({ booking, key: crypto.randomUUID() })
                    }}
                  >
                    취소
                  </button>
                </div>
              )}
            </article>
          )
        })}
        {list.data && list.data.meta.last_page > 1 && (
          <div className="pager">
            <button
              className="icon-button"
              aria-label="이전 페이지"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page} / {list.data.meta.last_page}
            <button
              className="icon-button"
              aria-label="다음 페이지"
              disabled={page === list.data.meta.last_page}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
      {confirm && (
        <Dialog
          title={confirm.booking.code + ' 예약을 취소할까요?'}
          close={() => {
            if (!cancel.isPending) setConfirm(null)
          }}
        >
          <p className="fineprint">
            {dateText(slotFor(confirm.booking).date)} · {hoursText(slotFor(confirm.booking))}
            <br />
            취소하면 다른 회원이 이 시간에 예약할 수 있습니다.
          </p>
          {cancel.error && <Problem error={cancel.error} />}
          <div className="modal-buttons">
            <button className="secondary" disabled={cancel.isPending} onClick={() => setConfirm(null)}>
              유지
            </button>
            <button className="danger" disabled={cancel.isPending} onClick={() => cancel.mutate(confirm)}>
              {cancel.isPending ? '취소 중…' : '예약 취소'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
