// Invoke after deploying the same dist/ tree. Only GET our own static assets.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const local = readFileSync('dist/index.html', 'utf8')
const canonical = local.match(/<link rel="canonical" href="(https:\/\/[a-z0-9.-]+)\/"/)?.[1]
assert.ok(canonical, 'Missing release URL in index.html')
assert.ok(local.includes('property="og:image" content="' + canonical + '/media/share.jpg"'))
const files = readdirSync('dist', { recursive: true }).filter(
  (file) => file !== '_headers' && statSync(join('dist', file)).isFile(),
)
const hash = (file) => createHash('sha256').update(file).digest('hex')
let count = 0
let size = 0

async function check(file) {
  const url =
    canonical +
    '/' +
    file
      .split(sep)
      .join('/')
      .replace(/(^|\/)index\.html$/, '$1')
  const src = readFileSync(join('dist', file))
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, 200, url)
  assert.equal(
    hash(Buffer.from(await response.arrayBuffer())),
    hash(src),
    'Published bytes differ for ' + file,
  )
  const header = (name) => response.headers.get(name) ?? ''
  assert.equal(header('x-content-type-options'), 'nosniff', file)
  if (file.endsWith('index.html')) {
    const csp = header('content-security-policy')
    assert.match(csp, /script-src 'self';/)
    assert.match(csp, /media-src 'self' blob:;/)
    assert.match(csp, /frame-ancestors 'none'/)
    assert.ok(!header('set-cookie'), 'Expected a public static response without sign-in')
  }
  if (file.endsWith('.pdf')) assert.match(header('content-type'), /^application\/pdf\b/i)
  if (file.endsWith('.mp4')) assert.match(header('content-type'), /^video\/mp4\b/i)
  if (file.endsWith('.vtt')) assert.match(header('content-type'), /^text\/vtt\b/i)
  if (file.endsWith('.jpg')) assert.match(header('content-type'), /^image\/jpeg\b/i)
  if (file.startsWith('assets' + sep)) assert.match(header('cache-control'), /immutable/)
  count++
  size += src.length
}
const queue = [...files]
async function consume() {
  while (queue.length > 0) await check(queue.shift())
}
await Promise.all(Array.from({ length: 4 }, consume))
assert.equal(count, files.length)
console.log(`Verified ${count} static files (${size} bytes) from ${canonical} · SHA-256 and headers match`)
