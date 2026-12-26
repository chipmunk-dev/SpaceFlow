const { test, expect } = require('playwright/test')

const button = (page, name) => page.getByRole('button', { name, exact: true })
const modal = (page) => page.locator('dialog[open]')
const seat = (page, code) => page.locator(`:is(.space-item,.marker)[aria-label^="${code} "]`)
const upcoming = (page, code) => page.locator('.booking-row.upcoming').filter({ hasText: code })
const memberName = ['김민지', '이현우', '박서연']

async function sign(page, index = 0) {
  await page.goto('/')
  await page.locator('.person').nth(index).click()
  await page.locator('form button[type="submit"]').click()
  await expect(button(page, memberName[index] + ' 계정')).toBeVisible()
  await expect(page.locator('.work-head')).toBeVisible()
}
async function list(page) {
  await button(page, '목록').click()
  await expect(page.locator('.space-item')).toHaveCount(24)
}
async function cancel(page, code) {
  await button(upcoming(page, code), '취소').click()
  await button(modal(page), '예약 취소').click()
  await expect(upcoming(page, code)).toHaveCount(0)
  await expect(page.locator('.booking-row.cancelled').filter({ hasText: code }).first()).toBeVisible()
}

test('unauthenticated API and missing CSRF token are rejected over HTTP', async ({ request }) => {
  const headers = { Accept: 'application/json' }
  expect((await request.get('/api/v1/floors/1', { headers })).status()).toBe(401)
  const forged = await request.post('/login', { headers, data: { profile: 'minji' } })
  expect(forged.status()).toBe(419)
  expect((await request.get('/api/v1/me', { headers })).status()).toBe(401)
})

test('the 3D map and list expose the same 24 spaces, states and selection', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await sign(page)
  await expect(page.locator('.marker')).toHaveCount(24)
  await expect(page.locator('canvas')).toBeVisible()
  await expect(seat(page, 'B03')).toHaveAttribute('aria-pressed', 'true')
  await expect(seat(page, 'B02')).toHaveAccessibleName('B02 예약됨 창가 · 1인석')
  const labels = await page
    .locator('.marker')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')))
  for (const label of labels) {
    await button(page, label).click()
    await expect(page.locator('.space-identity h2')).toHaveText(label.split(' ')[0])
  }
  await button(page, '확대').click()
  await expect(button(page, '축소')).toBeEnabled()
  await button(page, '위에서 보기').click()
  await expect(button(page, '위에서 보기')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '전체 보기').click()
  await list(page)
  await expect(seat(page, 'M02')).toHaveAttribute('aria-pressed', 'true')
  for (const label of labels) {
    await button(page, label).click()
    await expect(page.locator('.space-identity h2')).toHaveText(label.split(' ')[0])
  }
  await seat(page, 'B04').click()
  await button(page, '3D 배치도').click()
  await expect(seat(page, 'B04')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '공간 필터').click()
  await button(modal(page), '5명').click()
  await button(modal(page), '화면 공유').click()
  await button(modal(page), '필터 적용').click()
  await expect(page.locator('.marker')).toHaveCount(1)
  await expect(page.locator('.space-identity h2')).toHaveText('M02')
  await expect(page.getByLabel('회의 인원')).toHaveValue('5')
  await button(page, '조건 지우기').click()
  await expect(page.locator('.marker')).toHaveCount(24)
  expect(errors).toEqual([])
})

test('WebGL failure falls back to a fully keyboard-accessible reservation', async ({ page }) => {
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : context.call(this, type, ...args)
    }
  })
  await sign(page, 1)
  await expect(page.locator('.space-item')).toHaveCount(24)
  await expect(seat(page, 'B03')).toHaveAttribute('aria-pressed', 'true')
  await seat(page, 'B04').press('Enter')
  await expect(button(page, '예약하기')).toBeEnabled()
  await button(page, '예약하기').press('Enter')
  await expect(modal(page)).toContainText('B04')
  await page.keyboard.press('Escape')
  await expect(modal(page)).toHaveCount(0)
  await button(page, '예약하기').press('Enter')
  await button(modal(page), '예약 확정').press('Enter')
  await button(modal(page), '내 예약 보기').press('Enter')
  await expect(upcoming(page, 'B04')).toContainText('10:00 – 11:00')
  await button(upcoming(page, 'B04'), '취소').press('Enter')
  await button(modal(page), '예약 취소').press('Enter')
  await expect(upcoming(page, 'B04')).toHaveCount(0)
  await expect(page.locator('.booking-row.cancelled').first()).toBeVisible()
})

test('two independent sessions contend for B03, the losing member can choose B04', async ({
  page,
  browser,
  baseURL,
}) => {
  const second = await browser.newPage({
    baseURL,
    viewport: { width: 1440, height: 940 },
    reducedMotion: 'reduce',
  })
  try {
    await Promise.all([sign(page), sign(second, 1)])
    for (const client of [page, second]) {
      await list(client)
      await seat(client, 'B03').click()
      await button(client, '예약하기').click()
      await expect(modal(client)).toContainText('10:00 – 11:00')
    }
    const confirm = async (client) => {
      const response = client.waitForResponse(
        (r) => r.url().endsWith('/api/v1/bookings') && r.request().method() === 'POST',
      )
      await button(modal(client), '예약 확정').click()
      return (await response).status()
    }
    const statuses = await Promise.all([confirm(page), confirm(second)])
    const [winner, loser] = statuses[0] === 201 ? [page, second] : [second, page]
    expect([...statuses].sort()).toEqual([201, 409])
    await expect(loser.locator('.issue')).toContainText('먼저 예약')
    await expect(loser.locator('.alternatives button').first()).toContainText('B04')
    await expect(loser.locator('.alternatives button').first()).toContainText('2.25m')
    await loser.getByRole('button', { name: /^대안 B04 / }).click()
    await expect(loser.locator('.slot-summary')).toContainText('10:00 – 11:00')
    await button(loser, '예약하기').click()
    await button(modal(loser), '예약 확정').click()
    for (const [client, code] of [
      [winner, 'B03'],
      [loser, 'B04'],
    ]) {
      await button(modal(client), '내 예약 보기').click()
      await expect(upcoming(client, code)).toBeVisible()
      await client.reload()
      await expect(client.locator('.booking-row.upcoming')).toHaveCount(1)
      await expect(upcoming(client, code)).toBeVisible()
    }
    await cancel(winner, 'B03')
    await cancel(loser, 'B04')
  } finally {
    await second.close()
  }
})

test('390px mobile booking can be edited, cancelled and signed out', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await sign(page)
  await expect(page.locator('.space-item')).toHaveCount(24)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await expect(seat(page, 'B03')).toBeInViewport({ ratio: 0.98 })
  await seat(page, 'B03').click()
  await button(modal(page), '예약하기').click()
  await button(modal(page), '예약 확정').click()
  await button(modal(page), '내 예약 보기').click()
  await button(upcoming(page, 'B03'), '변경').click()
  await expect(page.locator('.edit-notice')).toBeVisible()
  await seat(page, 'B04').click()
  await button(modal(page), '예약 변경하기').click()
  await button(modal(page), '변경 확정').click()
  await button(modal(page), '내 예약 보기').click()
  await expect(upcoming(page, 'B04')).toBeVisible()
  await expect(upcoming(page, 'B03')).toHaveCount(0)
  await cancel(page, 'B04')
  await page.locator('.profile-toggle').click()
  await button(page, '로그아웃').click()
  await expect(page.locator('.sign-card')).toBeVisible()
  await page.reload()
  await expect(page.locator('.sign-card')).toBeVisible()
})

test('operator can block and release a free desk and stats reflect the change', async ({ page }) => {
  await sign(page, 2)
  const stats = page.locator('.stats')
  await expect(stats).toContainText('616칸')
  await expect(stats).toContainText('4시간')
  await button(page, '점검할 공간 선택').click()
  await seat(page, 'B06').click()
  await expect(page.locator('.first-conflict')).toContainText('10:30 – 11:00 예약')
  await seat(page, 'B03').click()
  await list(page)
  await seat(page, 'B03').click()
  await button(page, '점검 등록').click()
  await modal(page).getByRole('textbox').fill('테스트 전원 점검')
  await button(modal(page), '점검 확정').click()
  await button(modal(page), '운영 관리').click()
  await expect(stats).toContainText('614칸')
  await expect(stats).toContainText('5시간')
  const row = page.locator('.admin-item').filter({ hasText: '테스트 전원 점검' })
  await button(row, '해제').click()
  await button(modal(page), '점검 해제').click()
  await expect(row).toHaveCount(0)
  await expect(stats).toContainText('616칸')
  await expect(stats).toContainText('4시간')
})

test('a lost response reuses the same key without creating a second booking', async ({ page }) => {
  await sign(page, 1)
  await list(page)
  await seat(page, 'B03').click()
  const keys = []
  await page.route('**/api/v1/bookings', async (route) => {
    keys.push(route.request().headers()['idempotency-key'])
    const response = await route.fetch()
    if (keys.length === 1) {
      expect(response.status()).toBe(201)
      await route.abort('failed')
    } else {
      expect(response.headers()['idempotency-replayed']).toBe('true')
      await route.fulfill({ response })
    }
  })
  await button(page, '예약하기').click()
  await button(modal(page), '예약 확정').click()
  await button(modal(page), '내 예약 보기').click()
  await expect(upcoming(page, 'B03')).toHaveCount(1)
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[0]).toEqual(keys[1])
  await cancel(page, 'B03')
})

test('time changes cannot submit previous availability while a response is pending', async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 810 })
  await sign(page)
  await list(page)
  await expect(button(page, '예약하기')).toBeEnabled()
  let finish
  const gate = new Promise((resolve) => {
    finish = resolve
  })
  await page.route('**/api/v1/availability?*', async (route) => {
    const request = new URL(route.request().url())
    if (request.searchParams.get('starts_at').includes('T11:00')) {
      await gate
    }
    await route.continue()
  })
  try {
    await page.getByLabel('시작 시간').selectOption('660')
    await expect(button(page, '예약하기')).toBeDisabled()
    await expect(seat(page, 'B03')).toHaveAccessibleName('B03 조회 중 창가 · 1인석')
    await page.getByLabel('시작 시간').selectOption('1290')
    await expect(page.getByLabel('이용 시간')).toHaveValue('30')
    await expect(button(page, '예약하기')).toBeEnabled()
    await expect(page.locator('.slot-summary')).toContainText('21:30 – 22:00')
  } finally {
    finish()
  }
  await button(page, '예약하기').click()
  await expect(modal(page)).toContainText('21:30 – 22:00')
  await page.keyboard.press('Escape')
  for (const [width, height] of [
    [390, 844],
    [320, 680],
    [940, 830],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(seat(page, 'B03')).toBeInViewport({ ratio: 0.98 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.getByLabel('시작 시간')).toHaveValue('1290')
  }
})

const weekdayOf = (isoDate) => '일월화수목금토'[new Date(isoDate + 'T00:00:00Z').getUTCDay()] + '요일'
const review = async (page) => {
  await button(page, '변경 검토').click()
  await expect(modal(page).locator('.assessment')).toBeVisible()
}
const saveConfig = async (page) => {
  await review(page)
  await button(modal(page), '설정 저장').click()
  await expect(modal(page)).toHaveCount(0)
  await expect(button(page, '변경 검토')).toBeDisabled()
}
const resetDraft = async (page) => {
  await button(page, '변경 취소').click()
  await button(modal(page), '변경 취소').click()
  await expect(modal(page)).toHaveCount(0)
  await expect(button(page, '변경 검토')).toBeDisabled()
}
const plan = (page, code) => page.locator('.plan-seat[aria-label^="' + code + ' "]')
const control = (page, name) => page.getByLabel(name, { exact: true })

test('operator can drag, rotate, edit by keyboard and review conflicts without losing a draft', async ({
  page,
}) => {
  await sign(page, 2)
  await button(page, '공간 설정').click()
  await expect(page.locator('.plan-seat')).toHaveCount(24)
  await expect(control(page, '공간 정원')).toBeDisabled()
  const x = control(page, '가로 좌표')
  await expect(x).toHaveValue('5625')
  const box = await plan(page, 'B03').boundingBox()
  const startX = box.x + box.width / 2,
    startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 10, startY, { steps: 4 })
  await page.mouse.up()
  const moved = Number(await x.inputValue()) - 5625
  expect(moved).toBeGreaterThan(0)
  expect(moved % 50).toBe(0)
  await plan(page, 'B03').press('Shift+ArrowRight')
  await expect(x).toHaveValue(String(5635 + moved))
  await button(page, '180°').click()
  await expect(button(page, '180°')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '이 공간 복원').click()
  await expect(x).toHaveValue('5625')
  await x.fill('7875')
  await expect(page.locator('.jump-alert')).toContainText('겹칩니다')
  await expect(button(page, '변경 검토')).toBeDisabled()
  await expect(page.locator('.plan-seat[aria-invalid="true"]')).toHaveCount(2)
  await button(page, '이 공간 복원').click()
  await plan(page, 'M01').click()
  await control(page, '공간 정원').selectOption('3')
  await review(page)
  await expect(modal(page)).toContainText('기존 예약 4명 · 새 정원 3명')
  await expect(button(modal(page), '설정 저장')).toHaveCount(0)
  await button(modal(page), '수정으로 돌아가기').click()
  await expect(control(page, '공간 정원')).toHaveValue('3')
  await control(page, '공간 정원').selectOption('5')
  await button(page, '3D 미리보기').click()
  await expect(page.locator('.plan-panel .marker')).toHaveCount(24)
  await expect(page.locator('.plan-panel canvas')).toBeVisible()
  await button(page, '공간 보기').click()
  await expect(page.locator('.space-board')).toBeVisible()
  await button(page, '운영 관리').click()
  await expect(control(page, '공간 정원')).toHaveValue('5')
  await page.locator('.profile-toggle').click()
  await button(page, '로그아웃').click()
  await expect(modal(page)).toContainText('저장하지 않고 나갈까요?')
  await button(modal(page), '계속 편집').click()
  await button(page, '영업시간').click()
  const day = weekdayOf(await control(page, '영업시간 적용 시작일').inputValue())
  await control(page, day + ' 마감').selectOption('09:00:00')
  await expect(page.locator('.time-error')).toBeVisible()
  await expect(button(page, '변경 검토')).toBeDisabled()
  await control(page, day + ' 마감').selectOption('22:00:00')
  await page.getByRole('switch', { name: day + ' 영업' }).click()
  await expect(control(page, day + ' 개점')).toBeDisabled()
  await review(page)
  await expect(modal(page)).toContainText('새 영업시간 밖')
  await expect(modal(page)).toContainText('정원 4명 → 5명')
  await expect(button(modal(page), '설정 저장')).toHaveCount(0)
  await button(modal(page), '수정으로 돌아가기').click()
  await resetDraft(page)
  await control(page, '월요일 개점').selectOption('07:30:00')
  await button(page, '월요일 설정을 화~금에 복사').click()
  await expect(control(page, '금요일 개점')).toHaveValue('07:30:00')
  await expect(control(page, '토요일 개점')).toHaveValue('09:00:00')
  await resetDraft(page)
})

test('daily and weekly zone reports use the same reserved slots and allow day drilldown', async ({
  page,
}) => {
  await sign(page, 2)
  const [initial] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/admin/floors/1') && r.request().method() === 'GET'),
    button(page, '공간 설정').click(),
  ])
  expect(initial.status()).toBe(200)
  const { data } = await initial.json()
  const demo = require('../src/demo/lounge.json')
  expect(data.resources).toEqual(demo.resources.map((space) => ({ ...space, active: true })))
  expect(data.fixed).toEqual(require('../src/demo/fixed.json'))
  expect(data.opening_hours).toEqual(demo.opening_hours)
  await button(page, '예약 현황').click()
  const date = await control(page, '날짜').inputValue()
  await control(page, '운영 구역').selectOption('B')
  await expect(page.locator('.stats')).toContainText('예약 5칸 / 운영 208칸')
  await expect(page.locator('.admin-item')).toHaveCount(2)
  await button(page, '주간 통계').click()
  await expect(page.locator('.bars button')).toHaveCount(7)
  await expect(page.locator('.bars [aria-current]')).toContainText('2.4%')
  await expect(page.locator('.week-cards')).toContainText('운영 1456칸')
  await button(page, '이전 주').click()
  await expect(page.locator('.bars [aria-current]')).toHaveCount(1)
  await button(page, '다음 주').click()
  await control(page, '날짜').fill(date)
  await page.locator('.bars [aria-current]').click()
  await expect(button(page, '예약 현황')).toHaveAttribute('aria-pressed', 'true')
  await expect(control(page, '날짜')).toHaveValue(date)
  await expect(control(page, '운영 구역')).toHaveValue('B')
  await expect(page.locator('.stats')).toContainText('예약 5칸 / 운영 208칸')
})

test('a new booking between preview and save blocks the operator write and preserves the reservation', async ({
  page,
  browser,
  baseURL,
}) => {
  const member = await browser.newPage({ baseURL, viewport: { width: 1200, height: 880 } })
  try {
    await Promise.all([sign(page, 2), sign(member)])
    await button(page, '공간 설정').click()
    await page.getByRole('switch', { name: '예약 허용' }).click()
    await review(page)
    await expect(button(modal(page), '설정 저장')).toBeEnabled()
    await button(member, '예약하기').click()
    await button(modal(member), '예약 확정').click()
    await button(modal(member), '내 예약 보기').click()
    await expect(upcoming(member, 'B03')).toHaveCount(1)
    await button(modal(page), '설정 저장').click()
    await expect(modal(page).locator('.impact-line.stop')).toContainText('운영 중지 불가')
    await expect(button(modal(page), '설정 저장')).toHaveCount(0)
    await button(modal(page), '수정으로 돌아가기').click()
    await resetDraft(page)
    await expect(page.getByRole('switch', { name: '예약 허용' })).toHaveAttribute('aria-checked', 'true')
    await member.reload()
    await expect(upcoming(member, 'B03')).toHaveCount(1)
    await cancel(member, 'B03')
  } finally {
    await member.close()
  }
})

test('two operators save one version and members see the persisted floor and calendar after reload', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newPage({ baseURL, viewport: { width: 1240, height: 900 } })
  const member = await browser.newPage({ baseURL, viewport: { width: 1280, height: 900 } })
  try {
    await Promise.all([sign(page, 2), sign(other, 2)])
    await button(page, '공간 설정').click()
    const original = Number((await page.locator('.floor-version').innerText()).slice(1))
    await button(other, '공간 설정').click()
    await control(other, '공간 코드').fill('B03-Y')
    await review(other)
    await plan(page, 'B03').press('ArrowRight')
    await expect(control(page, '가로 좌표')).toHaveValue('5675')
    await button(page, '모니터').click()
    await plan(page, 'B04').click()
    await page.getByRole('switch', { name: '예약 허용' }).click()
    await plan(page, 'M01').click()
    await control(page, '공간 정원').selectOption('5')
    await button(page, '영업시간').click()
    const day = weekdayOf(await control(page, '영업시간 적용 시작일').inputValue())
    await control(page, day + ' 개점').selectOption('08:30:00')
    await review(page)
    await expect(modal(page)).toContainText('공간 3개 · 즉시 적용')
    await expect(modal(page)).toContainText('09:00 – 22:00 → 08:30 – 22:00')
    await expect(modal(page)).toContainText('일정 유지')
    await button(modal(page), '설정 저장').click()
    await expect(modal(page)).toHaveCount(0)
    await expect(page.locator('.floor-version')).toHaveText('v' + (original + 1))
    await expect(page.locator('.planned-hour').first()).toContainText('08:30')
    await button(modal(other), '설정 저장').click()
    await expect(modal(other)).toContainText('다른 화면에서')
    await expect(modal(other)).not.toContainText('저장할 수 있습니다')
    await button(modal(other), '최신 설정 불러오기').click()
    await button(modal(other), '변경 취소').click()
    await expect(control(other, '공간 코드')).toHaveValue('B03')
    await expect(control(other, '가로 좌표')).toHaveValue('5675')
    await page.reload()
    await button(page, '변경 이력').click()
    const history = page.locator('.change-history article').first()
    await expect(history).toContainText('박서연')
    await expect(history).toContainText('B03, B04, M01')
    await expect(history).toContainText(day + ' 영업시간')
    await history.locator('summary').click()
    await expect(history.locator('details')).toContainText('위치 (5625, 1700) → (5675, 1700) mm')
    await expect(history.locator('details')).toContainText('정원 4명 → 5명')
    await expect(history.locator('details')).toContainText('09:00 – 22:00 → 08:30 – 22:00')
    await sign(member)
    await expect(button(member, '운영 관리')).toHaveCount(0)
    await expect(member.locator('.marker')).toHaveCount(23)
    await expect(seat(member, 'B04')).toHaveCount(0)
    await expect(member.locator('.space-identity').locator('..')).toContainText('모니터')
    await expect(control(member, '시작 시간').locator('option').first()).toHaveText('08:30')
    await control(member, '시작 시간').selectOption('510')
    await seat(member, 'M01').click()
    await expect(control(member, '회의 인원').locator('option')).toHaveCount(5)
    await expect(member.locator('.details .room-chair')).toHaveCount(5)
    await expect(button(member, '예약하기')).toBeEnabled()
    await button(member, '예약하기').click()
    await expect(modal(member)).toContainText('08:30')
    // Restore the original layout and schedule so subsequent test runs are independent.
    await button(page, '공간 설정').click()
    await expect(control(page, '가로 좌표')).toHaveValue('5675')
    await plan(page, 'B03').press('ArrowLeft')
    await button(page, '모니터').click()
    await plan(page, 'B04').click()
    await page.getByRole('switch', { name: '예약 허용' }).click()
    await plan(page, 'M01').click()
    await control(page, '공간 정원').selectOption('4')
    await button(page, '영업시간').click()
    await control(page, day + ' 개점').selectOption('09:00:00')
    const retried = []
    await page.route('**/api/v1/admin/floors/1', async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue()
      const response = await route.fetch()
      retried.push(route.request().headers()['idempotency-key'])
      if (retried.length === 1) {
        expect(response.status()).toBe(200)
        return route.abort('failed')
      }
      expect(response.headers()['idempotency-replayed']).toBe('true')
      return route.fulfill({ response })
    })
    await saveConfig(page)
    expect(retried).toHaveLength(2)
    expect(retried[0]).toBeTruthy()
    expect(retried[0]).toBe(retried[1])
    await expect(page.locator('.floor-version')).toHaveText('v' + (original + 2))
    const stale = member.waitForResponse(
      (response) => response.url().endsWith('/api/v1/bookings') && response.request().method() === 'POST',
    )
    await button(modal(member), '예약 확정').click()
    const blocked = await stale
    expect(blocked.status()).toBe(409)
    expect((await blocked.json()).code).toBe('FLOOR_CHANGED')
    await expect(modal(member)).toHaveCount(0)
    await expect(control(member, '시작 시간').locator('option').first()).toHaveText('09:00')
    await button(page, '예약 현황').click()
    await expect(page.locator('.stats')).toContainText('예약 12칸 / 운영 616칸')
  } finally {
    await other.close()
    await member.close()
  }
})
