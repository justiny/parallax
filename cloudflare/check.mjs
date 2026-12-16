import { spawn } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { setTimeout as sleep } from 'node:timers/promises'
import { readdirSync } from 'node:fs'
const server = spawn(
  'node_modules/.bin/wrangler',
  ['dev', '--local', '--port', '8979', '--ip', '127.0.0.1'],
  { stdio: ['ignore', 'ignore', 'inherit'], detached: true }
)
const get = (path) => fetch('http://127.0.0.1:8979' + path, { redirect: 'manual' })
try {
  for (let i = 0; i < 70; i++) {
    if (await get('/').catch(() => false)) break
    await sleep(250)
  }
  const js = readdirSync('dist/assets').find((file) => file.endsWith('.js'))
  for (const path of ['/', '/maps/alps.png', '/assets/' + js, '/maps/clearance.bin']) {
    const res = await get(path)
    assert.equal(res.status, 200)
    assert.equal(res.headers.has('www-authenticate'), false)
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
    assert.ok((await res.arrayBuffer()).byteLength > 1024)
    console.log('Passed', path)
  }
} finally {
  if (server.exitCode === null) process.kill(-server.pid, 'SIGTERM')
}
