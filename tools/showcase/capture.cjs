// Run against the disposable Compose QA project only. No cookies or credentials are exported.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const { mkdirSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const dir = path.resolve(__dirname, '../../.work/film/raw')
const origin = 'http://127.0.0.1:18088'
const manifest = { width: 1440, height: 1024, scale: 2, frames: {} }
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const label = (p, name) => p.getByLabel(name, { exact: true })
const modal = (p) => p.locator('dialog[open]')
const seat = (p, code) => p.locator(`:is(.space-item,.marker)[aria-label^="${code} "]`)
const layout = (p, code) => p.locator(`.plan-seat[aria-label^="${code} "]`)
const settle = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
  })
async function shot(p, name, targets = {}, delay = 180) {
  await settle(p)
  if (delay) await p.waitForTimeout(delay)
  const boxes = {}
  for (const [key, sel] of Object.entries(targets)) {
    const loc = typeof sel === 'string' ? p.locator(sel).first() : sel
    await loc.waitFor({ state: 'visible' })
    const rect = await loc.boundingBox()
    assert.ok(rect, name + ' ' + key)
    boxes[key] = [rect.x, rect.y, rect.width, rect.height].map((n) => +n.toFixed(1))
  }
  await p.screenshot({ path: path.join(dir, name + '.png'), animations: 'disabled' })
  manifest.frames[name] = boxes
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
  console.log(name)
}
async function member(p, index) {
  await p.goto(origin)
  await p.locator('.person').nth(index).click()
  await p.locator('form button[type=submit]').click()
  await p.locator('.work-head').waitFor()
  if (index < 2) {
    await p.locator('.marker.available').first().waitFor()
    await seat(p, 'B03').waitFor()
    assert.equal(await seat(p, 'B03').getAttribute('aria-pressed'), 'true')
  } else await p.locator('.admin-item').first().waitFor()
}
async function confirm(p) {
  const reply = p.waitForResponse(
    (r) => r.url().endsWith('/api/v1/bookings') && r.request().method() === 'POST',
  )
  await btn(modal(p), '예약 확정').click()
  return (await reply).status()
}
function checkRows(date) {
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/)
  const input = `SELECT COUNT(DISTINCT b.id), COUNT(c.slot_start)
   FROM bookings b JOIN resources r ON b.resource_id=r.id
   LEFT JOIN slot_claims c ON b.id=c.booking_id
   WHERE r.code='B03' AND b.cancelled_at IS NULL
   AND b.starts_at=CONVERT_TZ('${date} 10:00:00','+09:00','+00:00');`
  const rows = execFileSync(
    'docker',
    [
      'compose',
      '-p',
      'spaceflow-qa',
      '-f',
      'compose.yaml',
      '-f',
      'compose.browser.yaml',
      'exec',
      '-T',
      'db',
      'sh',
      '-c',
      'MYSQL_PWD=$MYSQL_PASSWORD mysql -u$MYSQL_USER $MYSQL_DATABASE -NB',
    ],
    { cwd: path.resolve(__dirname, '../..'), input, encoding: 'utf8', windowsHide: true },
  )
    .trim()
    .split(/\s+/)
    .map(Number)
  assert.deepEqual(rows, [1, 2])
  return { confirmed: rows[0], claims: rows[1] }
}
async function record(browser) {
  const page = async () => {
    const p = await browser.newPage({
      viewport: { width: manifest.width, height: manifest.height },
      deviceScaleFactor: manifest.scale,
      reducedMotion: 'reduce',
      locale: 'ko-KR',
      timezoneId: 'Asia/Seoul',
    })
    p.setDefaultTimeout(9000)
    p.on('pageerror', (e) => console.warn(e.message))
    return p
  }
  mkdirSync(dir, { recursive: true })
  const p = await page()
  const q = await page()
  const adm = await page()
  await p.goto(origin)
  await p.locator('.sign-card').waitFor()
  await shot(p, 'entry', { enter: 'form .primary', art: '.lounge-art', profiles: '.people' })
  await Promise.all([member(p, 0), member(q, 1)])
  const date = await label(p, '날짜').inputValue()
  manifest.date = date
  await shot(
    p,
    'floor',
    {
      zone: btn(p, '창가'),
      date: '.date-select',
      slot: '.time-select',
      board: '.space-board',
      map: '.floor-scene',
      info: '.details',
      active: seat(p, 'B03'),
    },
    500,
  )
  await btn(p, '창가').click()
  assert.equal(await p.locator('.marker').count(), 8)
  await shot(p, 'window', { list: btn(p, '목록'), active: seat(p, 'B03'), map: '.floor-scene' })
  await btn(p, '목록').click()
  assert.equal(await p.locator('.space-item').count(), 8)
  await shot(p, 'list', { three: btn(p, '3D 배치도'), active: seat(p, 'B03'), board: '.space-board' })
  await btn(p, '3D 배치도').click()
  await p.locator('canvas').first().waitFor()
  await shot(p, 'model', { zoom: btn(p, '확대'), active: seat(p, 'B03') }, 500)
  await btn(p, '확대').click()
  await shot(p, 'zoom', { zoom: btn(p, '확대'), active: seat(p, 'B03') })
  await btn(p, '확대').click()
  await shot(p, 'close', {
    active: seat(p, 'B03'),
    info: '.details',
    book: btn(p, '예약하기'),
    map: '.floor-scene',
    slot: '.slot-summary',
  })
  await p.mouse.move(744, 580)
  await p.mouse.down()
  for (let i = 1; i <= 36; i++) {
    const step = (1 - Math.cos((Math.PI * i) / 36)) * 0.5
    await p.mouse.move(744 - 211 * step, 580 - 29 * step)
    await shot(p, 'pan' + i, { active: seat(p, 'B03') }, 0)
  }
  await p.mouse.up()
  await seat(p, 'B03').click()
  await shot(p, 'focus', {
    active: seat(p, 'B03'),
    info: '.details',
    book: btn(p, '예약하기'),
    slot: '.slot-summary',
  })
  await btn(q, '창가').click()
  await btn(q, '확대').click()
  await btn(q, '확대').click()
  for (const [client, id] of [
    [p, 'a'],
    [q, 'b'],
  ]) {
    await btn(client, '예약하기').click()
    assert.match(await modal(client).innerText(), /10:00 – 11:00/)
    await shot(client, 'confirm-' + id, { modal: modal(client), ok: btn(modal(client), '예약 확정') })
  }
  const status = await Promise.all([confirm(p), confirm(q)])
  assert.deepEqual([...status].sort(), [201, 409])
  const [yes, no] = status[0] === 201 ? [p, q] : [q, p]
  await no.locator('.issue').waitFor()
  const alt = no.getByRole('button', { name: /^대안 B04 / })
  await alt.waitFor()
  assert.match(await alt.innerText(), /2.25m/)
  manifest.race = { status, ...checkRows(date) }
  console.log('Verified:', manifest.race)
  await shot(yes, 'ok', { modal: modal(yes), next: btn(modal(yes), '내 예약 보기') })
  await shot(no, 'conflict', {
    info: '.details',
    warning: '.issue',
    choice: alt,
    map: '.floor-scene',
    alternatives: '.alternatives',
    seat: seat(no, 'B03'),
  })
  await alt.click()
  assert.equal(await label(no, '날짜').inputValue(), date)
  assert.match(await no.locator('.slot-summary').innerText(), /10:00 – 11:00/)
  await shot(no, 'instead', {
    active: seat(no, 'B04'),
    book: btn(no, '예약하기'),
    slot: '.slot-summary',
    info: '.details',
  })
  await btn(no, '예약하기').click()
  await shot(no, 'confirm-alt', { modal: modal(no), ok: btn(no, '예약 확정') })
  assert.equal(await confirm(no), 201)
  await btn(modal(no), '내 예약 보기').waitFor()
  await shot(no, 'ok-alt', { modal: modal(no), next: btn(modal(no), '내 예약 보기') })
  await btn(modal(no), '내 예약 보기').click()
  await no.reload()
  await no.locator('.booking-row.upcoming').filter({ hasText: 'B04' }).waitFor()
  await shot(no, 'bookings', { item: '.booking-row.upcoming' })
  await p.close()
  await q.close()
  await operator(adm)
}
async function operator(adm) {
  await member(adm, 2)
  const go = (name) => btn(adm, name).click()
  await shot(adm, 'dashboard', { pick: btn(adm, '점검할 공간 선택'), stats: '.stats' })
  await go('점검할 공간 선택')
  await seat(adm, 'B03').click()
  await adm.locator('.first-conflict').waitFor()
  assert.match(await adm.locator('.first-conflict').innerText(), /10:00 – 10:30/)
  await shot(adm, 'blocked', {
    seat: seat(adm, 'B03'),
    info: '.details',
    notice: '.first-conflict',
    back: btn(adm, '운영 관리').last(),
  })
  await btn(adm, '운영 관리').last().click()
  await go('공간 설정')
  await layout(adm, 'B03').waitFor()
  await layout(adm, 'B03').click()
  const box = await layout(adm, 'B03').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await shot(adm, 'layout', { desk: layout(adm, 'B03'), room: layout(adm, 'M01') })
  await adm.mouse.move(x, y)
  await adm.mouse.down()
  for (let n = 1; n <= 12; n++) {
    await adm.mouse.move(x, y + (32 * n) / 12)
    await shot(adm, 'drag' + n, { desk: layout(adm, 'B03') }, 0)
  }
  await adm.mouse.up()
  await layout(adm, 'M01').click()
  await label(adm, '공간 정원').selectOption('5')
  await shot(adm, 'capacity', {
    room: layout(adm, 'M01'),
    capacity: label(adm, '공간 정원'),
    hours: btn(adm, '영업시간'),
  })
  await go('영업시간')
  const start = await label(adm, '영업시간 적용 시작일').inputValue()
  const day = '일월화수목금토'[new Date(start + 'T00:00:00Z').getUTCDay()] + '요일'
  await label(adm, day + ' 개점').selectOption('08:30:00')
  await shot(adm, 'hours', { hour: label(adm, day + ' 개점'), review: btn(adm, '변경 검토') })
  await go('변경 검토')
  await modal(adm).locator('.assessment').waitFor()
  await shot(adm, 'review', { modal: modal(adm) })
  await btn(modal(adm), '설정 저장').click()
  await modal(adm).waitFor({ state: 'hidden' })
  await go('변경 이력')
  await adm.locator('details').first().locator('summary').click()
  await shot(adm, 'history', { diff: 'details' })
  await go('주간 통계')
  await adm.locator('.bars').first().waitFor()
  await shot(adm, 'weekly', { chart: '.bars' })
}
;(async () => {
  const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, headless: true })
  try {
    await record(b)
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
