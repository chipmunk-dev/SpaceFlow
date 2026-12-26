import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './portfolio.css'
import { clock } from './domain'

// This page explains recorded outcomes. It never submits a reservation.
const steps = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view]'))
const shots = Array.from(document.querySelectorAll<HTMLImageElement>('[data-shot]'))
const details = document.querySelector<HTMLParagraphElement>('.mobile-explanation')!
const preview = document.querySelector<HTMLButtonElement>('.preview')!
const zoom = document.querySelector<HTMLDialogElement>('#zoom')!
const viewport = zoom.querySelector<HTMLElement>('.zoom-body')!
const full = viewport.querySelector('img')!
const caption = zoom.querySelector('strong')!
const [prev, next, closeDialog] = zoom.querySelectorAll('button')
let current = 0

function selectStep(index: number) {
  current = (index + steps.length) % steps.length
  const chosen = steps[current]
  for (const step of steps) step.setAttribute('aria-pressed', String(step === chosen))
  for (const picture of shots) picture.hidden = picture.dataset.shot !== chosen.dataset.view
  const picture = shots.find((image) => !image.hidden)!
  details.textContent = chosen.querySelector('small')!.textContent
  caption.textContent = chosen.querySelector('span:nth-child(2)')!.textContent
  preview.setAttribute('aria-label', caption.textContent + ' 화면 확대')
  if (zoom.open) {
    full.src = picture.src
    full.alt = picture.alt
    // Center the relevant part of each screenshot when the viewer can pan.
    viewport.scrollTo(
      full.clientWidth * Number(picture.dataset.center) - viewport.clientWidth / 2,
      (full.clientHeight - viewport.clientHeight) / 2,
    )
  }
}

function move(event: KeyboardEvent, index: number) {
  const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
  if (!delta) return
  event.preventDefault()
  selectStep(index + delta)
  if (!zoom.open) steps[current].focus({ preventScroll: true })
}

steps.forEach((step, i) => {
  step.addEventListener('click', () => selectStep(i))
  step.addEventListener('keydown', (event) => move(event, i))
})
preview.addEventListener('click', () => {
  zoom.showModal()
  selectStep(current)
})
prev.addEventListener('click', () => selectStep(current - 1))
next.addEventListener('click', () => selectStep(current + 1))
closeDialog.addEventListener('click', () => zoom.close())
zoom.addEventListener('keydown', (event) => {
  if (event.target === viewport && viewport.scrollWidth > viewport.clientWidth) return
  move(event, current)
})
zoom.addEventListener('click', (event) => {
  if (event.target === zoom) zoom.close()
})
zoom.addEventListener('close', () => preview.focus({ preventScroll: true }))
selectStep(0)

const choices = document.querySelectorAll<HTMLButtonElement>('.times button')
const result = document.querySelector<HTMLElement>('.verdict')!
const bar = document.querySelector<HTMLElement>('.candidate')!
function showOverlap(selected: HTMLButtonElement) {
  for (const button of choices) button.setAttribute('aria-pressed', String(button === selected))
  const start = Number(selected.value)
  const end = start + 60
  const from = Math.max(start, 600)
  const until = Math.min(end, 660)
  const overlaps = until > from
  bar.style.setProperty('--start', String(1 + (start - 570) / 30))
  bar.classList.toggle('free', !overlaps)
  result.classList.toggle('free', !overlaps)
  result.querySelector('strong')!.textContent = overlaps ? '409 · 예약 충돌' : '201 · 예약 가능'
  result.querySelector('p')!.textContent = overlaps
    ? `${clock(from)}부터 ${clock(until)}까지 ${until - from}분이 겹칩니다.`
    : `기존 예약이 끝나는 ${clock(start)}부터 ${clock(end)}까지 이용할 수 있습니다.`
}
choices.forEach((btn) => btn.addEventListener('click', () => showOverlap(btn)))
showOverlap(choices[2])
