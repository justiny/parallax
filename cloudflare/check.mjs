import { spawn } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { readdirSync } from 'node:fs'
const password = randomBytes(24).toString('hex')
const email = 'test@example.invalid'
const server = spawn(
  'node_modules/.bin/wrangler',
  [
    'dev',
    '--local',
    '--port',
    '8979',
    '--ip',
    '127.0.0.1',
    '--var',
    'AUTH_MODE:password',
    '--var',
    'ALLOWED_EMAILS:' + email,
    '--var',
    'SITE_PASSWORD:' + password,
  ],
  { stdio: ['ignore', 'ignore', 'inherit'], detached: true }
)
const auth = (user, pass) => ({
  Authorization: 'Basic ' + Buffer.from(user + ':' + pass).toString('base64'),
})
const get = (path, headers) => fetch('http://127.0.0.1:8979' + path, { headers, redirect: 'manual' })
try {
  for (let i = 0; i < 70; i++) {
    if (await get('/').catch(() => false)) break
    await sleep(250)
  }
  const js = readdirSync('dist/assets').find((file) => file.endsWith('.js'))
  for (const path of ['/', '/maps/alps.png', '/assets/' + js, '/maps/clearance.bin']) {
    assert.equal((await get(path)).status, 401)
    assert.equal((await get(path, auth(email, 'incorrect'))).status, 401)
    assert.equal((await get(path, auth('other@example.invalid', password))).status, 401)
    const res = await get(path, auth(email, password))
    assert.equal(res.status, 200)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.ok((await res.arrayBuffer()).byteLength > 1024)
    console.log('Passed', path)
  }
} finally {
  if (server.exitCode === null) process.kill(-server.pid, 'SIGTERM')
}
