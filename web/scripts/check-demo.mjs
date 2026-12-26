import { readdirSync, readFileSync, lstatSync } from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const dir = 'dist'
const required = new Set([
  'index.html',
  'portfolio/index.html',
  'portfolio/SpaceFlow.pdf',
  '_headers',
  'lounge.webp',
  'mark.svg',
  'Pretendard-LICENSE.txt',
  'THIRD-PARTY-NOTICES.txt',
  'media/spaceflow.mp4',
  'media/spaceflow.ko.vtt',
  'media/poster.webp',
  'media/share.jpg',
  'places/A.svg',
  'places/B.svg',
  'places/C.svg',
])
const files = readdirSync(dir, { recursive: true })
  .filter((name) => {
    const stat = lstatSync(path.join(dir, name))
    assert.ok(!stat.isSymbolicLink(), 'No links in the public site')
    return stat.isFile()
  })
  .map((name) => name.split(path.sep).join('/'))
assert.ok(files.length < 500, 'Too many assets')
for (const entry of required) assert.ok(files.includes(entry), 'Missing ' + entry)
const overview = readFileSync(path.join(dir, 'portfolio/index.html'), 'utf8')
for (const shot of ['floor', 'capacity', 'conflict', 'hours', 'review']) {
  const asset = files.find((file) => file.startsWith('assets/' + shot + '-') && file.endsWith('.webp'))
  assert.ok(asset && overview.includes('/' + asset), 'Missing portfolio screenshot for ' + shot)
}
assert.ok(overview.includes('href="/portfolio/SpaceFlow.pdf"') && overview.includes('href="/?video=1"'))
assert.doesNotMatch(overview, /(?:src|srcset)="(?:https?:)?\/\//i)
assert.deepEqual(readFileSync('dist/portfolio/SpaceFlow.pdf'), readFileSync('portfolio/SpaceFlow.pdf'))
let bytes = 0
let demo = false
for (const file of files) {
  assert.ok(
    required.has(file) ||
      /^assets\/(?:floor|capacity|conflict|hours|review)-[\w-]{8,}\.webp$/.test(file) ||
      /^assets\/[\w.-]+-[\w-]{8,}\.(js|css|woff2)$/.test(file),
    'Unexpected public asset in ' + file,
  )
  const content = readFileSync(path.join(dir, file))
  bytes += content.length
  assert.ok(content.length > 0 && content.length < 5 * 1024 * 1024, file + ' is empty or 5 MiB or larger')
  if (file === 'portfolio/SpaceFlow.pdf') {
    assert.equal(content.toString('ascii', 0, 5), '%PDF-')
    assert.ok(content.length < 1024 * 1024, 'Application attachment must fit in 1 MiB')
    assert.doesNotMatch(content.toString('latin1'), /\/JavaScript\b|\/Launch\b|\/EmbeddedFile\b/)
    continue
  }
  if (file === 'media/spaceflow.mp4') {
    assert.equal(content.toString('ascii', 4, 8), 'ftyp')
    assert.ok(
      content.includes('moov') && content.indexOf('moov') < content.indexOf('mdat'),
      'Expected a fast-start MP4',
    )
  }
  if (file === 'media/spaceflow.ko.vtt') assert.ok(content.toString('utf8').startsWith('WEBVTT\n'))
  if (/\.(?:woff2|webp|jpg|mp4)$/.test(file)) continue
  const body = content.toString('utf8')
  assert.doesNotMatch(
    body,
    /\/api\/v1|\/sanctum\/csrf-cookie|SpaceFlow!24|MYSQL_ROOT_PASSWORD|DB_PASSWORD|APP_KEY=|GEMINI_API_KEY|generativelanguage\.googleapis\.com|AIza[0-9a-zA-Z_-]{35}|CLOUDFLARE_API_TOKEN|-----BEGIN [A-Z ]*PRIVATE KEY-----/i,
    'Unexpected backend code or key in ' + file,
  )
  if (body.includes('이 탭의 가상 데이터입니다')) demo = true
}
assert.ok(demo, 'Missing demo mode notice')
const deployment = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
assert.deepEqual(Object.keys(deployment.assets).sort(), ['directory', 'not_found_handling'])
assert.equal(deployment.workers_dev, true)
assert.equal(deployment.preview_urls, false)
assert.equal(deployment.assets.directory, './dist')
assert.equal(deployment.assets.not_found_handling, 'single-page-application')
assert.ok(
  Object.keys(deployment).every((key) =>
    ['name', 'assets', 'compatibility_date', 'workers_dev', 'preview_urls'].includes(key),
  ),
  'Only static asset hosting is allowed',
)
console.log(`Demo checks passed · ${files.length} files · ${(bytes / 1024 / 1024).toFixed(2)} MiB on disk`)
