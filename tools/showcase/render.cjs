// 1080p edit of the real QA browser frames. No network or production data.
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const { join, resolve } = require('node:path')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { scenes, duration, fps } = require('./story.cjs')
const root = resolve(__dirname, '../..'),
  work = join(root, '.work/film'),
  output = join(root, 'output')
const raw = join(work, 'raw'),
  data = JSON.parse(readFileSync(join(raw, 'manifest.json'), 'utf8'))
const shotDate = new Date(data.date + 'T00:00:00Z')
const reservationDate =
  shotDate.getUTCMonth() +
  1 +
  '월 ' +
  shotDate.getUTCDate() +
  '일 (' +
  '일월화수목금토'[shotDate.getUTCDay()] +
  ')'
const W = 1920,
  H = 1080,
  ink = '#12362c',
  green = '#006750',
  mint = '#a0f3cc',
  white = '#ffffff',
  grey = '#48675e',
  coral = '#b6601a'
const canvas = createCanvas(W, H),
  g = canvas.getContext('2d')
if (!GlobalFonts.loadFontsFromDir(join(work, 'fonts'))) throw new Error('Missing Pretendard fonts')
const clamp = (x) => Math.max(0, Math.min(x, 1))
const lerp = (a, b, s) => a + (b - a) * s
const mix = (a, b, s) => a.map((x, i) => lerp(x, b[i], s))
const ease = (s) => s * s * (3 - 2 * s)
const curve = (t, start, end) => ease(clamp((t - start) / (end - start)))
const center = ([x, y, w, h]) => [x + w / 2, y + h / 2]
const mid = (k, id) => center(data.frames[k][id])
const rect = (x, y, w, h, r, c) => {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fillStyle = c
  g.fill()
}
function outline(x, y, w, h, r, c, l = 3) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.strokeStyle = c
  g.lineWidth = l
  g.stroke()
}
function txt(text, x, y, size, weight = 600, color = ink, align = 'left', max = 1840) {
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = 'middle'
  g.font = weight + ' ' + size + 'px Pretendard'
  g.letterSpacing = -size * 0.03 + 'px'
  g.fillText(text, x, y, max)
}
function alpha(a, draw) {
  if (a <= 0) return
  g.save()
  g.globalAlpha *= clamp(a)
  draw()
  g.restore()
}
function shadow(x, y, w, h, r, color = '#ffffff', dark = false) {
  g.save()
  g.shadowColor = dark ? '#011d1648' : '#07332523'
  g.shadowOffsetY = 13
  g.shadowBlur = 38
  rect(x, y, w, h, r, color)
  g.restore()
}
function bg(dark) {
  const bg = createCanvas(W, H),
    c = bg.getContext('2d')
  let gradient = c.createLinearGradient(0, 0, W, H)
  gradient.addColorStop(0, dark ? '#09251e' : '#fafbf5')
  gradient.addColorStop(0.6, dark ? '#0b352b' : '#edf6ef')
  gradient.addColorStop(1, dark ? '#075041' : '#e0f0e9')
  c.fillStyle = gradient
  c.fillRect(0, 0, W, H)
  const sun = c.createRadialGradient(1550, 530, 0, 1550, 530, 1000)
  sun.addColorStop(0, dark ? '#23816b70' : '#acdbc482')
  sun.addColorStop(1, '#69b79500')
  c.fillStyle = sun
  c.fillRect(0, 0, W, H)
  c.fillStyle = dark ? '#a3e2cd1c' : '#17574615'
  for (let x = 20; x < W; x += 40)
    for (let y = 20; y < H; y += 40) {
      if (x < 1000 && y < 720) continue
      c.beginPath()
      c.arc(x, y, 1.25, 0, Math.PI * 2)
      c.fill()
    }
  return bg
}
const paper = bg(false),
  pine = bg(true)
function brand(x, y, s, dark) {
  g.save()
  g.translate(x, y)
  g.scale(s / 40, s / 40)
  rect(0, 0, 40, 40, 12, green)
  g.fillStyle = white
  g.beginPath()
  g.moveTo(6, 16)
  g.lineTo(20, 8)
  g.lineTo(34, 16)
  g.lineTo(20, 24)
  g.fill()
  g.fillStyle = mint
  g.beginPath()
  g.moveTo(6, 22)
  g.lineTo(10.2, 19.6)
  g.lineTo(20, 25.2)
  g.lineTo(29.8, 19.6)
  g.lineTo(34, 22)
  g.lineTo(20, 30)
  g.fill()
  txt('SpaceFlow', 52, 20, 33, 800, dark ? white : ink)
  g.restore()
}
const pool = new Map()
async function images(keys) {
  for (const k of keys) {
    if (pool.has(k)) {
      const image = pool.get(k)
      pool.delete(k)
      pool.set(k, image)
      continue
    }
    const img = await loadImage(join(raw, k + '.png'))
    pool.set(k, img)
    if (pool.size > 10) pool.delete(pool.keys().next().value)
  }
}
function panel(k, source, dest, rad = 30, elevation = true) {
  const [x, y, w, h] = dest
  const [sx, sy, sw, sh] = source
  const img = pool.get(k)
  if (!img) throw Error('Frame ' + k + ' missing')
  const scale = data.scale
  if (elevation) shadow(x, y, w, h, rad, white)
  g.save()
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.beginPath()
  g.roundRect(x, y, w, h, rad)
  g.clip()
  g.drawImage(img, sx * scale, sy * scale, sw * scale, sh * scale, x, y, w, h)
  g.restore()
  return {
    point: ([px, py]) => [x + ((px - sx) * w) / sw, y + ((py - sy) * h) / sh],
    box: ([px, py, pw, ph]) => [
      x + ((px - sx) * w) / sw,
      y + ((py - sy) * h) / sh,
      (pw * w) / sw,
      (ph * h) / sh,
    ],
  }
}
function crop(k, source, x, y, width, rad = 29, raised = true) {
  return panel(k, source, [x, y, width, (source[3] / source[2]) * width], rad, raised)
}
function ring(t, spot, start, end, light = '#00976c', radius = 16) {
  const v = curve(t, start, start + 0.18) * (1 - curve(t, end - 0.12, end))
  alpha(v, () => {
    let [x, y, w, h] = spot
    const pad = 6 + 4 * (1 - v)
    outline(x - pad, y - pad, w + 2 * pad, h + 2 * pad, radius, light, 4)
  })
}
function cursor(pos, click = -1, color = ink, name = '', size = 1) {
  const [x, y] = pos
  g.save()
  g.translate(x, y)
  if (click >= 0 && click < 0.44) {
    const u = click / 0.44
    alpha((1 - u) * 0.85, () => {
      g.beginPath()
      g.arc(0, 0, 14 + u * 48, 0, Math.PI * 2)
      g.strokeStyle = '#22d391'
      g.lineWidth = 7 * (1 - u)
      g.stroke()
    })
  }
  let s = size * (1 - (click > 0 && click < 0.2 ? 0.22 * Math.sin((click / 0.2) * Math.PI) : 0))
  g.scale(s, s)
  g.shadowBlur = 7
  g.shadowColor = '#061d1c45'
  g.shadowOffsetY = 3
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(39, 24)
  g.lineTo(21, 27)
  g.lineTo(12, 43)
  g.closePath()
  g.lineWidth = 4.5
  g.lineJoin = 'round'
  g.strokeStyle = white
  g.stroke()
  g.fillStyle = color
  g.fill()
  g.shadowColor = 'transparent'
  if (name) {
    rect(28, 37, 130, 53, 25, color)
    txt(name, 93, 63, 27, 700, white, 'center')
  }
  g.restore()
}
function pointer(t, steps, origin, point) {
  let pos = origin
  for (const [a, b, target] of steps) pos = mix(pos, target, curve(t, a, b))
  cursor(pos, t - point)
}
function chrome(t, dark = false) {
  const [start, chapter, caption] = scenes.findLast((s) => s[0] <= t)
  const id = ['공간 탐색', '동시 예약', '대안 예약', '운영 관리'].indexOf(chapter) + 1
  brand(88, 49, 47, dark)
  txt('0' + id + '    /    ' + chapter, 1828, 74, 31, 700, dark ? mint : green, 'right')
  const line = curve(t, start, start + 0.16)
  alpha(line, () => txt(caption, 960, 951 + (1 - line) * 9, 43, 700, dark ? white : ink, 'center', 1740))
  for (const [i, from] of [3.5, 20, 35, 45].entries()) {
    const left = 88 + i * 411,
      until = [20, 35, 45, 56][i]
    rect(left, 1022, 395, 5, 2.5, dark ? '#387566' : '#c4d9cf')
    const width = 395 * clamp((t - from) / (until - from))
    if (width > 1) rect(left, 1022, width, 5, 2.5, dark ? mint : green)
  }
  txt('00:' + String(Math.floor(t)).padStart(2, '0'), 1832, 1024, 25, 600, dark ? mint : grey, 'right')
}
function title(t) {
  g.drawImage(pine, 0, 0)
  brand(99, 103, 68, true)
  const p = curve(t, 0, 0.62)
  alpha(0.5 + 0.5 * p, () => {
    txt('같은 자리를', 97, 384 + 20 * (1 - p), 103, 800, white)
    txt('동시에 누르면?', 97, 510 + 20 * (1 - p), 103, 800, mint)
  })
  txt('3D 공유 오피스 예약 서비스', 102, 675, 40, 500, '#d1e6dc')
  txt('PHP  ·  Laravel  ·  React  ·  Three.js', 103, 934, 30, 600, '#bdd7ca')
  let x = 832 + 65 * (1 - curve(t, 0, 0.78))
  const tile = crop('floor', data.frames.floor.map, x, 217, 1030, 48)
  const point = tile.point(mid('floor', 'active'))
  const target = [point[0] - 10, point[1] + 20]
  alpha(curve(t, 0.4, 0.7), () =>
    cursor(mix([1450, 730], target, curve(t, 0.5, 1.95)), t - 2.42, '#03654e', '김민지', 1.22),
  )
  alpha(curve(t, 0.75, 1.05), () => {
    const pos = mix([1690, 276], [point[0] + 29, point[1] - 6], curve(t, 0.88, 2.19))
    g.save()
    g.translate(...pos)
    g.scale(1, -1)
    cursor([0, 0], t - 2.42, '#ae5526', '', 1.19)
    g.restore()
    rect(pos[0] + 30, pos[1] - 104, 157, 60, 29, '#ae5526')
    txt('이현우', pos[0] + 108, pos[1] - 74, 32, 700, white, 'center')
  })
}

function explore(t) {
  g.drawImage(paper, 0, 0)
  const F = data.frames
  if (t < 10.5) {
    const k = t < 6.26 ? 'floor' : t < 8.08 ? 'window' : t < 10.12 ? 'list' : 'model'
    const base = [0, 77, 1440, 618]
    const close = [23, 176, 1006, 431.8]
    const prog = curve(t, 6.52, 7.2)
    const s = panel(k, mix(base, close, prog), [90, 146 + 26 * (1 - curve(t, 3.5, 3.88)), 1740, 747], 32)
    const time = s.box(F.floor.slot)
    ring(t, time, 3.8, 5.6, green, 22)
    ring(t, s.box(F.list.active), 8.25, 9.78, green, 23)
    const click = t >= 10.12 ? 10.12 : t >= 8.08 ? 8.08 : 6.26
    pointer(
      t,
      [
        [3.67, 4.34, s.point([1230, 166])],
        [5.03, 6.24, s.point(mid('floor', 'zone'))],
        [6.7, 7.96, s.point(mid('window', 'list'))],
        [8.36, 8.98, s.point([695, 343])],
        [9.34, 10.04, s.point(mid('list', 'three'))],
      ],
      [1550, 690],
      click,
    )
  } else if (t < 15) {
    const frame = Math.min(36, Math.max(1, Math.floor((t - 11.67) * fps) + 1))
    const k =
      t < 10.92 ? 'model' : t < 11.32 ? 'zoom' : t < 11.67 ? 'close' : t < 14.05 ? 'pan' + frame : 'focus'
    const box = F.floor.map
    const s = crop(k, box, 90, 146, 1147, 32)
    const textX = 1310
    txt('B03', textX, 352, 112, 800, green)
    txt('창가  ·  1인석', textX, 457, 55, 700, ink)
    rect(textX, 543, 405, 2, 1, '#b1d2c0')
    txt(reservationDate, textX, 630, 38, 500, grey)
    txt('10:00 – 11:00', textX, 706, 59, 700, ink)

    const active = s.point(mid(k, 'active'))
    const drag = s.point([
      744 - (211 * (1 - Math.cos(Math.PI * (frame / 36)))) / 2,
      580 - (29 * (1 - Math.cos(Math.PI * (frame / 36)))) / 2,
    ])
    if (t < 14.05) {
      pointer(
        t,
        [
          [10.5, 10.9, s.point(mid('model', 'zoom'))],
          [11.35, 11.67, drag],
          [12.88, 13.89, active],
        ],
        [957, 592],
        t >= 14 ? 14.05 : t >= 11.67 ? 11.67 : t >= 11.32 ? 11.32 : 10.92,
      )
    } else {
      cursor(mix(s.point(mid('pan36', 'active')), active, curve(t, 14.05, 14.36)), t - 14.05)
      ring(t, s.box(F.focus.active), 14.18, 15, green, 18)
    }
  } else {
    const cut = [240, 348, 631, 373]
    const s = crop('focus', cut, 90, 188, 1112, 33)
    const info = crop('focus', F.focus.info, 1252, 143, 564, 32)
    ring(t, info.box([1053, 476, 143, 31]), 15.4, 17.26, green)
    ring(t, info.box(F.focus.slot), 17.39, 18.67, green)
    pointer(
      t,
      [
        [15.15, 16.1, info.point([1194, 492])],
        [16.83, 17.85, info.point([1230, 565])],
        [18.24, 19.26, info.point(mid('focus', 'book'))],
      ],
      s.point(mid('focus', 'active')),
      19.42,
    )
  }
  chrome(t)
}
function race(t) {
  g.drawImage(pine, 0, 0)
  const F = data.frames
  if (t < 28) {
    for (const i of [0, 1]) {
      const ok = data.race.status[i] === 201
      const k = 'confirm-' + (i ? 'b' : 'a')
      let x = i ? 1048 : 142
      const offset = 40 * (1 - curve(t, 20 + i * 0.09, 20.42 + i * 0.09))
      const v = curve(t, 23.87, 24.15)
      const who = i ? '이현우' : '김민지'
      txt(who, x, 181, 45, 700, white)
      if (t >= 23.87) {
        const c = ok ? mint : '#ffca95'
        alpha(v, () => txt(ok ? '201   Created' : '409   Conflict', x + 730, 181, 43, 700, c, 'right'))
      } else txt('회원 0' + (i + 1), x + 730, 181, 30, 600, '#b9dbcf', 'right')
      if (t < 23.99) {
        const shot = crop(k, F[k].modal, x, 244 + offset, 730, 34)
        const okPoint = shot.point(mid(k, 'ok'))
        pointer(
          t,
          [
            [20.72 + i * 0.2, 22.49, shot.point([324 + 500, 538])],
            [22.55, 23.42, okPoint],
          ],
          [x + 183, 450],
          23.58,
        )
      } else if (ok) {
        crop('ok', F.ok.modal, x, 252 + (1 - v) * 18, 730, 34)
        alpha(curve(t, 24.22, 24.55), () => txt('예약 확정', x + 365, 838, 43, 700, mint, 'center'))
      } else {
        const shot = crop('conflict', [1040, 390, 338, 303], x, 244 + (1 - v) * 18, 730, 32)
        ring(t, shot.box(F.conflict.warning), 24.5, 27.92, '#cb6c29', 25)
      }
    }
    rect(958, 159, 2, 700, 1, '#468677')
  } else {
    const v = curve(t, 28, 28.45)
    const y = 152 + (1 - v) * 18
    shadow(99, y, 1722, 706, 43, '#f6faf5', true)
    txt('MySQL', 168, y + 85, 48, 800, ink)
    txt('B03     /     10:00 – 11:00', 1749, y + 85, 35, 600, grey, 'right')
    rect(168, y + 146, 1583, 2, 1, '#cdded6')
    txt('예약', 172, y + 236, 45, 700, ink)
    txt('bookings', 172, y + 296, 30, 500, grey)
    const width = 1172 * curve(t, 28.03, 28.83)
    if (width > 4) rect(575, y + 199, width, 131, Math.min(23, width / 2), green)
    alpha(curve(t, 28.4, 28.88), () =>
      txt('B03    ·    예약 ' + data.race.confirmed + '건', 1161, y + 265, 43, 700, white, 'center'),
    )
    txt('점유 시간', 172, y + 441, 45, 700, ink)
    txt('slot_claims', 172, y + 501, 30, 500, grey)
    rect(575, y + 400, 576, 134, 21, '#e4eee6')
    rect(1171, y + 400, 576, 134, 21, '#e4eee6')
    for (let i = 0; i < data.race.claims; i++) {
      const x = 575 + i * 596
      alpha(curve(t, 30.49 + i * 0.48, 30.97 + i * 0.48), () => {
        rect(x, y + 400, 576, 134, 21, '#b9efd5')
        txt(i ? '10:30 – 11:00' : '10:00 – 10:30', x + 288, y + 467, 42, 700, ink, 'center')
      })
    }
    alpha(curve(t, 31.72, 32.05), () => {
      txt('30분 × 2칸', 1161, y + 615, 37, 700, green, 'center')
    })
  }
  chrome(t, true)
}

function alternate(t) {
  g.drawImage(paper, 0, 0)
  const F = data.frames
  if (t < 38.5) {
    const s = crop('conflict', [1029.6, 388, 360, 520], 1204, 139, 532, 33)
    txt('B03', 157, 249, 56, 700, grey)
    txt('대신 고를 수 있는 자리', 157, 347, 72, 800, ink)
    rect(158, 457, 884, 2, 1, '#bdd7cd')
    const p = curve(t, 35.19, 35.68)
    alpha(p, () => {
      txt('B04', 157, 608 + (1 - p) * 25, 117, 800, green)
      txt('2.25m', 1035, 608, 70, 700, green, 'right')
      txt('같은 창가    ·    콘센트 있음', 161, 738, 46, 600, ink)
    })
    ring(t, s.box(F.conflict.choice), 35.94, 38.47, green, 20)
    pointer(t, [[35.65, 37.51, s.point(mid('conflict', 'choice'))]], [1710, 434], 38.1)
  } else if (t < 40.28) {
    crop('instead', [435, 366, 541, 332], 89, 189, 1112, 34)
    const card = crop('instead', F.instead.info, 1252, 143, 564, 32)
    ring(t, card.box(F.instead.slot), 38.54, 39.96, green)
    pointer(t, [[38.85, 39.9, card.point(mid('instead', 'book'))]], card.point([1220, 525]), 40.04)
  } else if (t < 42) {
    const k = t < 41.12 ? 'confirm-alt' : 'ok-alt'
    const s = crop(k, F[k].modal, 535, 170, 850, 37)
    if (t < 41.12) pointer(t, [[40.29, 40.87, s.point(mid(k, 'ok'))]], [890, 501], 40.96)
    else cursor(s.point(mid(k, 'next')), t - 41.78)
  } else {
    txt('내 예약', 131, 258, 67, 800, ink)
    txt(
      'B04    /    ' + (data.race.status[0] === 409 ? '김민지' : '이현우'),
      1787,
      262,
      39,
      600,
      grey,
      'right',
    )
    const s = crop('bookings', [49, 202, 816, 215], 126, 361 + 20 * (1 - curve(t, 42, 42.37)), 1668, 32)
    ring(t, s.box([237, 299, 324, 81]), 42.22, 44.78, green, 22)
  }
  chrome(t)
}
function ops(t) {
  const F = data.frames
  g.drawImage(paper, 0, 0)
  if (t < 47) {
    const s = crop('dashboard', [9, 92, 1422, 610], 90, 150, 1740, 32)
    ring(t, s.box(F.dashboard.pick), 45.21, 46.94, green)
    pointer(t, [[45.24, 46.28, s.point(mid('dashboard', 'pick'))]], [820, 560], 46.66)
  } else if (t < 50) {
    const m = crop('blocked', [166, 297, 482, 333], 90, 137, 1090, 31)
    const n = crop('blocked', [1029.6, 225, 360, 441], 1216, 142, 605, 31)
    cursor(m.point(mid('blocked', 'seat')), t - 47.1)
    ring(t, n.box(F.blocked.notice), 47.4, 49.94, coral, 14)
  } else if (t < 52.83) {
    const drag = Math.min(12, Math.max(1, Math.floor((t - 50.3) * 22) + 1))
    const k = t < 50.3 ? 'layout' : t < 51.5 ? 'drag' + drag : 'capacity'
    const s = crop(k, [12, 323, 1416, 603], 90, 150, 1740, 32)
    const desk = s.point(mid(k === 'capacity' ? 'drag12' : k, 'desk'))
    const room = s.point(mid('capacity', 'room'))
    const cap = s.point(mid('capacity', 'capacity'))
    pointer(
      t,
      [
        [50.04, 50.18, desk],
        [50.98, 51.45, room],
        [51.57, 51.98, cap],
      ],
      s.point([392, 481]),
      t >= 52 ? 52 : t >= 51.5 ? 51.51 : 50.2,
    )
    ring(t, s.box(F.capacity.capacity), 51.65, 52.81, green)
  } else if (t < 53.94) {
    const y = F.hours.hour[1]
    const s = crop('hours', [48, Math.min(489, Math.max(150, y - 174)), 937, 398], 90, 148, 1740, 31)
    ring(t, s.box(F.hours.hour), 52.83, 53.93, green)
    cursor(s.point([F.hours.hour[0] + 135, y + 27]), t - 53.08)
  } else {
    const r = F.review.modal
    crop('review', [r[0], r[1], r[2], Math.min(352, r[3])], 90, 146, 1200, 30)
    txt('저장 전 검토', 1378, 341, 58, 800, ink, 'left', 436)
    txt('좌석 배치', 1381, 476, 42, 600, green)
    txt('회의실 4명 → 5명', 1381, 564, 42, 600, green)
    txt('개점 09:00 → 08:30', 1381, 652, 42, 600, green)
  }
  chrome(t)
}
function end(t) {
  g.drawImage(pine, 0, 0)
  brand(102, 96, 70, true)
  txt('v1.0', 1818, 136, 39, 600, mint, 'right')
  txt('로컬 동시 예약 테스트', 106, 342, 45, 600, '#b8dece')
  txt('20명 동시 요청 × 20회', 100, 487, 101, 800, white)
  const v = 0.65 + 0.35 * curve(t, 56.12, 56.62)
  alpha(v, () => txt('매번 1건만 확정', 100, 640 + 18 * (1 - v), 114, 800, mint))
  rect(105, 799, 1707, 2, 1, '#4f786a')
  txt('PHP · Laravel · MySQL    /    React · Three.js', 106, 874, 38, 600, white)
  txt('정적 체험판   월 추가 비용 0원', 1813, 874, 38, 700, mint, 'right')
  txt('AI 활용    기획 · 코드 · 테스트 · 일러스트 · 배경음', 106, 967, 29, 500, '#bfd8cb')
}
async function render(n) {
  const t = n / fps
  const pan = Math.min(36, Math.max(1, Math.floor((t - 11.67) * fps) + 1))
  const drag = Math.min(12, Math.max(1, Math.floor((t - 50.3) * 22) + 1))
  const keys =
    t < 3.5
      ? ['floor']
      : t < 10.5
        ? ['floor', 'window', 'list', 'model']
        : t < 15
          ? [
              t < 10.92
                ? 'model'
                : t < 11.32
                  ? 'zoom'
                  : t < 11.67
                    ? 'close'
                    : t < 14.05
                      ? 'pan' + pan
                      : 'focus',
            ]
          : t < 20
            ? ['focus']
            : t < 28
              ? ['confirm-a', 'confirm-b', 'ok', 'conflict']
              : t < 35
                ? []
                : t < 45
                  ? ['conflict', 'instead', 'confirm-alt', 'ok-alt', 'bookings']
                  : t < 50
                    ? ['dashboard', 'blocked']
                    : t < 52.83
                      ? [t < 50.3 ? 'layout' : t < 51.5 ? 'drag' + drag : 'capacity']
                      : t < 56
                        ? ['hours', 'review']
                        : []
  await images(keys)
  const draw = t < 3.5 ? title : t < 20 ? explore : t < 35 ? race : t < 45 ? alternate : t < 56 ? ops : end
  draw(t)
}
function subtitles() {
  const stamp = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ',')
  const contents = scenes
    .map(([start, , line], i) =>
      [i + 1, stamp(start) + ' --> ' + stamp(scenes[i + 1]?.[0] ?? duration), line].join('\n'),
    )
    .join('\n\n')
  writeFileSync(join(output, 'SpaceFlow-v1.0.ko.srt'), '\ufeff' + contents + '\n')
}
async function main() {
  mkdirSync(output, { recursive: true })
  subtitles()
  if (process.argv[2] === '--frames') {
    for (const time of process.argv.slice(3)) {
      await render(Math.round(Number(time) * fps))
      writeFileSync(join(work, 'frame-' + time + '.png'), canvas.toBuffer('image/png'))
    }
    return
  }
  if (!process.env.MUSIC) throw new Error('Set MUSIC to the original soundtrack WAV')
  const proc = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-v',
      'warning',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      W + 'x' + H,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-i',
      process.env.MUSIC,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-colorspace',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_range',
      'tv',
      '-c:v',
      'libx264',
      '-threads',
      '6',
      '-crf',
      '15',
      '-preset',
      'medium',
      '-g',
      '60',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-af',
      'atempo=0.91,afade=t=in:d=0.08,afade=t=out:st=57:d=2.95,apad',
      '-t',
      String(duration),
      '-movflags',
      '+faststart',
      '-metadata',
      'title=SpaceFlow v1.0',
      '-metadata',
      'comment=Local QA demo',
      join(output, 'SpaceFlow-v1.0.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
  )
  const done = once(proc, 'close')
  for (let i = 0; i < duration * fps; i++) {
    await render(i)
    if (!proc.stdin.write(Buffer.from(canvas.data()))) await once(proc.stdin, 'drain')
    if (i % (fps * 5) === 0) console.log('Rendered', i / fps, 'seconds')
  }
  proc.stdin.end()
  const [code] = await done
  if (code) throw new Error('ffmpeg exited with ' + code)
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
