const { test, expect } = require('playwright/test')
test.use({ baseURL: process.env.SPACEFLOW_DEMO_URL || 'http://127.0.0.1:8089' })

const btn = (scope, name) => scope.getByRole('button', { name, exact: true })
const dialog = (page) => page.locator('dialog[open]')
const choose = async (page, index) => {
  await page.locator('.person').nth(index).click()
  await page.locator('form button[type="submit"]').click()
  await expect(page.locator('.work-head')).toBeVisible()
}

test('static build has no data requests, supports conflict, role changes and resets on refresh', async ({
  page,
  baseURL,
}) => {
  const unexpected = []
  page.on('websocket', (s) => unexpected.push(s.url()))
  page.on('pageerror', (e) => unexpected.push(e.message))
  page.on('console', (message) => {
    if (message.type() === 'error') unexpected.push(message.text())
  })
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (
      new URL(req.url()).origin !== baseURL ||
      ['xhr', 'fetch', 'eventsource'].includes(req.resourceType()) ||
      req.method() !== 'GET'
    ) {
      unexpected.push(req.url())
      return route.abort()
    }
    return route.continue()
  })

  await page.goto('/')
  await expect(page.getByRole('note')).toContainText('이 탭의 가상 데이터')
  await expect(btn(page, '이메일로 로그인')).toHaveCount(0)
  await choose(page, 0)
  await expect(page.locator('.marker')).toHaveCount(24)
  await btn(page, '예약하기').click()
  await btn(dialog(page), '다른 회원이 먼저 예약한 상황 보기').click()
  await expect(page.locator('.issue')).toContainText('다른 회원이 먼저 예약')
  await expect(page.getByRole('button', { name: /^대안 B04 / })).toContainText('같은 창가 · 전원 있음')
  await expect(page.getByRole('button', { name: /^대안 B04 / })).toContainText('2.25m')
  await page.getByRole('button', { name: /^대안 B04 / }).click()
  await btn(page, '예약하기').click()
  await btn(dialog(page), '예약 확정').click()
  await btn(dialog(page), '내 예약 보기').click()
  await expect(page.locator('.booking-row.upcoming')).toContainText('B04')
  await btn(page, '변경').click()
  await btn(page, '목록').click()
  await btn(page, 'B05 예약 가능 창가 · 1인석').click()
  await btn(page, '예약 변경하기').click()
  await btn(dialog(page), '변경 확정').click()
  await btn(dialog(page), '내 예약 보기').click()
  await expect(page.locator('.booking-row.upcoming')).toContainText('B05')
  await btn(page, '취소').click()
  await btn(dialog(page), '예약 취소').click()
  await expect(page.locator('.booking-row.cancelled')).toContainText('B05')

  await page.locator('.profile-toggle').click()
  await btn(page, '체험 계정 전환').click()
  await choose(page, 2)
  await expect(page.locator('.admin-item').filter({ hasText: 'B03' })).toBeVisible()
  await expect(page.locator('.admin-item').filter({ hasText: 'B05' })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.sign-card')).toBeVisible()
  await choose(page, 0)
  await expect(btn(page, 'B03 예약 가능 창가 · 1인석')).toBeVisible()
  await btn(page, '내 예약').click()
  await expect(page.locator('.booking-history .empty')).toBeVisible()
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(unexpected).toEqual([])
})

test('mobile static preview shares edits only in the current tab and makes no API requests', async ({
  page,
  baseURL,
}) => {
  const unexpected = []
  page.on('pageerror', (e) => unexpected.push(e.message))
  page.on('websocket', (socket) => unexpected.push(socket.url()))
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (
      new URL(req.url()).origin !== baseURL ||
      req.method() !== 'GET' ||
      ['xhr', 'fetch', 'eventsource'].includes(req.resourceType())
    ) {
      unexpected.push(req.url())
      return route.abort()
    }
    return route.continue()
  })
  const field = (name) => page.getByLabel(name, { exact: true })
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await choose(page, 2)
  await btn(page, '공간 설정').click()
  await expect(page.locator('.plan-seat')).toHaveCount(24)
  await fits()
  await expect(page.locator('.draft-canvas').evaluate((n) => n.scrollWidth === n.clientWidth)).resolves.toBe(
    true,
  )
  await btn(page, '도면 확대').click()
  await expect(page.locator('.draft-canvas').evaluate((n) => n.scrollWidth > n.clientWidth)).resolves.toBe(
    true,
  )
  await btn(page, '전체 보기').click()
  await field('편집할 공간').selectOption('23')
  await field('공간 정원').selectOption('3')
  await btn(page, '변경 검토').click()
  await expect(dialog(page)).toContainText('기존 예약 4명')
  await expect(btn(dialog(page), '설정 저장')).toHaveCount(0)
  await btn(dialog(page), '수정으로 돌아가기').click()
  await field('공간 정원').selectOption('5')
  await field('편집할 공간').selectOption('11')
  await field('공간 코드').fill('b03-x')
  await expect(field('공간 코드')).toHaveValue('B03-X')
  await btn(page, '영업시간').click()
  const date = await field('영업시간 적용 시작일').inputValue()
  const day = '일월화수목금토'[new Date(date + 'T00:00:00Z').getUTCDay()] + '요일'
  await field(day + ' 개점').selectOption('08:30:00')
  await btn(page, '변경 검토').click()
  await expect(dialog(page)).toContainText('08:30')
  await btn(dialog(page), '설정 저장').click()
  await expect(page.locator('.floor-version')).toHaveText('v2')
  await page.setViewportSize({ width: 320, height: 700 })
  await fits()
  await btn(page, '변경 이력').click()
  await expect(page.locator('.change-history')).toContainText('B03-X, M01')
  await page.locator('.history-detail summary').click()
  await expect(page.locator('.history-detail')).toContainText('정원 4명 → 5명')
  await expect(page.locator('.history-detail')).toContainText('코드 B03 → B03-X')
  await fits()
  await btn(page, '주간 통계').click()
  await expect(page.locator('.bars button')).toHaveCount(7)
  await fits()
  await btn(page, '예약 현황').click()
  await expect(page.locator('.stats')).toContainText('640칸')
  await fits()
  await page.locator('.profile-toggle').click()
  await btn(page, '체험 계정 전환').click()
  await choose(page, 0)
  await expect(field('시작 시간').locator('option').first()).toHaveText('08:30')
  await expect(btn(page, 'B03-X 예약 가능 창가 · 1인석')).toBeVisible()
  await field('시작 시간').selectOption('510')
  await btn(page, 'M01 예약 가능 회의실 · 5인').click()
  await expect(dialog(page)).toContainText('최대 5인')
  await expect(dialog(page).locator('.room-chair')).toHaveCount(5)
  await field('회의 인원').selectOption('5')
  await btn(dialog(page), '예약하기').click()
  await btn(dialog(page), '예약 확정').click()
  await btn(dialog(page), '내 예약 보기').click()
  await expect(page.locator('.booking-row.upcoming')).toContainText('08:30')
  await expect(page.locator('.booking-row.upcoming .room-chair')).toHaveCount(5)
  await page.reload()
  await choose(page, 2)
  await btn(page, '공간 설정').click()
  await expect(page.locator('.floor-version')).toHaveText('v1')
  await expect(field('공간 코드')).toHaveValue('B03')
  await expect(field('공간 정원')).toBeDisabled()
  await btn(page, '변경 이력').click()
  await expect(page.locator('.change-history .empty')).toBeVisible()
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(unexpected).toEqual([])
})

test('the operator keeps the draft and can edit without WebGL on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 750 })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args)
    }
  })
  await page.goto('/')
  await choose(page, 2)
  await btn(page, '공간 설정').click()
  await btn(page, 'B03 배치').press('ArrowRight')
  await btn(page, '3D 미리보기').click()
  await expect(page.locator('.plan-caption')).toContainText('3D 미리보기를 사용할 수 없어')
  await expect(page.locator('.plan-seat')).toHaveCount(24)
  await expect(page.getByLabel('가로 좌표')).toHaveValue('5675')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const banner = await page.getByRole('note').boundingBox()
  const actions = await page.locator('.setting-bar').boundingBox()
  expect(actions.y + 1).toBeGreaterThanOrEqual(banner.y + banner.height)
  await btn(page, '변경 검토').click()
  await btn(dialog(page), '설정 저장').click()
  await expect(page.locator('.floor-version')).toHaveText('v2')
  await expect(page.getByLabel('가로 좌표')).toHaveValue('5675')
})

test('film is opt-in, plays locally, seeks by chapter, downloads and closes with Escape', async ({
  page,
  baseURL,
}) => {
  const requests = []
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.url().startsWith('blob:')) return
    const { origin, pathname } = new URL(r.url())
    if (origin !== baseURL || r.method() !== 'GET') errors.push(r.url())
    if (pathname.startsWith('/media/')) requests.push(pathname)
  })
  await page.goto('/')
  const open = btn(page, '시연 영상 1:00 보기')
  await expect(open).toBeVisible()
  expect(requests).toEqual([])
  await open.click()
  await expect(page).toHaveURL(/\/\?video=1$/)
  const movie = dialog(page).locator('video')
  await expect(movie).toBeVisible()
  await expect.poll(() => movie.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(2)
  const metadata = await movie.evaluate((v) => [
    v.duration,
    v.videoWidth,
    v.videoHeight,
    v.seekable.length,
    v.paused,
    v.currentSrc.startsWith('blob:'),
  ])
  expect(metadata).toEqual([60, 1600, 900, 1, true, true])
  expect(requests.filter((r) => r.endsWith('.mp4'))).toHaveLength(1)
  for (const [i, time] of [20, 35, 45, 56, 0].entries()) {
    const chapter = page.locator('.film-chapters button').nth((i + 1) % 5)
    await chapter.click()
    await expect
      .poll(() => movie.evaluate((v, t) => !v.paused && v.currentTime >= t && v.currentTime < t + 3, time))
      .toBe(true)
    await expect(chapter).toHaveAttribute('aria-current', 'step')
  }
  await movie.evaluate((v) => v.pause())
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: '영상 저장' }).click()
  const saved = await download
  expect(saved.suggestedFilename()).toBe('SpaceFlow-v1.0.mp4')
  expect(await saved.failure()).toBeNull()
  const original = await movie.evaluate((v) => v.currentSrc)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(baseURL + '/')
  await expect(movie).toHaveCount(0)
  await expect(open).toBeFocused()
  await page.goForward()
  await expect(movie).toBeVisible()
  expect(await movie.evaluate((v) => v.currentSrc)).not.toEqual(original)
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('mobile film deep link handles a failed download and returns to the demo without leaving the page', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/media/spaceflow.mp4', (route) => route.fulfill({ status: 503, body: 'Retry' }), {
    times: 1,
  })
  await page.goto('/?video=1')
  await expect(dialog(page).getByRole('alert')).toContainText('재생할 수 없습니다')
  const summary = page.getByText('영상 내용 읽기')
  await summary.click()
  await expect(dialog(page).locator('ol li')).toHaveCount(17)
  await expect(dialog(page).locator('ol li').last()).toContainText('매번 한 건만 확정')
  await summary.click()
  await btn(page, '다시 불러오기').click()
  await expect(dialog(page).locator('video')).toBeVisible()
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(await dialog(page).evaluate((d) => d.scrollWidth === d.clientWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await btn(dialog(page), '닫기').click()
  await expect(page).toHaveURL(baseURL + '/')
  await expect(page.locator('video')).toHaveCount(0)
  await choose(page, 0)
  await expect(page.locator('.space-item')).toHaveCount(24)
})
