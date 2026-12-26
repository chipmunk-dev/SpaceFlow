import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

if (!existsSync('.env')) {
  const env = readFileSync('.env.example', 'utf8')
    .replace('__APP_KEY__', 'base64:' + randomBytes(32).toString('base64'))
    .replace('__DB_PASSWORD__', randomBytes(24).toString('hex'))
    .replace('__MYSQL_ROOT_PASSWORD__', randomBytes(24).toString('hex'))
  writeFileSync('.env', env, { mode: 0o600, flag: 'wx' })
  console.log('SpaceFlow | Local keys have been created in .env')
}
