import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

// Never copy a whole working directory into the public site.
mkdirSync('dist/media', { recursive: true })
for (const file of ['spaceflow.mp4', 'spaceflow.ko.vtt', 'poster.webp', 'share.jpg']) {
  copyFileSync('portfolio/' + file, 'dist/media/' + file)
}
copyFileSync('portfolio/_headers', 'dist/_headers')

const origin = process.env.SPACEFLOW_PUBLIC_ORIGIN || 'https://spaceflow.cold-swallow.workers.dev'
assert.match(origin, /^https:\/\/[a-z0-9.-]+$/)
const title = 'SpaceFlow · 3D 공유 오피스 예약'
const description =
  '같은 좌석을 동시에 예약하면 어떻게 될까요? 3D 좌석 선택과 운영 관리를 체험하고 PHP·MySQL 동시 예약 처리 과정을 1분 영상으로 확인하세요.'
const tags = [
  '<meta name="description" content="' + description + '" />',
  '<meta property="og:type" content="website" />',
  '<meta property="og:locale" content="ko_KR" />',
  '<meta property="og:site_name" content="SpaceFlow" />',
  '<meta property="og:title" content="' + title + '" />',
  '<meta property="og:description" content="' + description + '" />',
  '<meta property="og:image" content="' + origin + '/media/share.jpg" />',
  '<meta property="og:image:alt" content="두 회원이 성수 라운지의 창가 B03을 가리키는 SpaceFlow 배치도" />',
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  '<meta name="twitter:card" content="summary_large_image" />',
  '<link rel="canonical" href="' + origin + '/" />',
  '<meta property="og:url" content="' + origin + '/" />',
]
const index = readFileSync('dist/index.html', 'utf8')
  .replace(/<meta name="description"[^>]+>/, tags.join('\n    '))
  .replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>')
assert.ok(index.includes('og:title'))
writeFileSync('dist/index.html', index)

const overview = 'dist/portfolio/index.html'
const projectPage = readFileSync(overview, 'utf8').replaceAll(
  'https://spaceflow.cold-swallow.workers.dev',
  origin,
)
assert.ok(projectPage.includes(origin + '/portfolio/'))
writeFileSync(overview, projectPage)
copyFileSync('portfolio/SpaceFlow.pdf', 'dist/portfolio/SpaceFlow.pdf')
