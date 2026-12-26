// Derive the small offline-playable site assets from the approved master.
const { execFileSync } = require('node:child_process')
const { mkdirSync, statSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const dir = path.join(root, 'web/portfolio')
const master = path.join(root, 'output/SpaceFlow-v1.0.mp4')
const log = path.join(root, '.work/film/spaceflow-pass')
const file = (name) => path.join(dir, name)
const run = (...args) =>
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', ...args], {
    windowsHide: true,
    stdio: 'inherit',
  })
mkdirSync(dir, { recursive: true })
mkdirSync(path.dirname(log), { recursive: true })
const encode = [
  '-i',
  master,
  '-map',
  '0:v:0',
  '-vf',
  'scale=1600:900:flags=lanczos,setsar=1',
  '-c:v',
  'libx264',
  '-profile:v',
  'high',
  '-level:v',
  '4.1',
  '-pix_fmt',
  'yuv420p',
  '-g',
  '90',
  '-threads',
  '6',
  '-preset',
  'slow',
  '-b:v',
  '558k',
  '-passlogfile',
  log,
]
run(...encode, '-pass', '1', '-an', '-f', 'null', '-')
run(
  ...encode,
  '-pass',
  '2',
  '-map',
  '0:a:0',
  '-c:a',
  'aac',
  '-b:a',
  '96k',
  '-ar',
  '48000',
  '-movflags',
  '+faststart',
  '-map_metadata',
  '-1',
  '-metadata',
  'title=SpaceFlow v1.0',
  file('spaceflow.mp4'),
)
const size = statSync(file('spaceflow.mp4')).size
if (size >= 5242880) throw Error('Increase compression to meet the 5 MiB budget.')
run(
  '-ss',
  '2.45',
  '-i',
  master,
  '-frames:v',
  '1',
  '-vf',
  'scale=1280:720:flags=lanczos',
  '-c:v',
  'libwebp',
  '-quality',
  '88',
  file('poster.webp'),
)
run(
  '-ss',
  '2.45',
  '-i',
  master,
  '-frames:v',
  '1',
  '-vf',
  'scale=1200:675:flags=lanczos,crop=1200:630',
  '-q:v',
  '2',
  file('share.jpg'),
)
const srt = readFileSync(path.join(root, 'output/SpaceFlow-v1.0.ko.srt'), 'utf8').trim()
writeFileSync(
  file('spaceflow.ko.vtt'),
  'WEBVTT\n\n' + srt.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2') + '\n',
)
console.log('Static MP4 ready · ' + size + ' bytes')
