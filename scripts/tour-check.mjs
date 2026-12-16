import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 710, height: 510 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-250))
  })
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (node, ...args) {
      if (node instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        window.meter = meter
        connect.call(this, meter)
      }
      return connect.call(this, node, ...args)
    }
  })
  await p.goto(process.env.TEST_URL || 'http://localhost:3000')
  await p.waitForSelector('#scale button')
  await p.click('#play')
  await p.click('#rate')
  await p.click('#speeds button:last-child')
  await p.click('[aria-label="Fly to Milky Way"]')
  await p.waitForSelector('#play[aria-label="Play ascent"]')
  await p.click('#play')
  await p.waitForSelector('#encounter')
  await p.waitForFunction(() => document.querySelector('#phase').textContent === 'Guided orbit', null, {
    timeout: 90000,
  })
  console.log('Reached orbit')
  if (process.env.CAPTURE) await p.screenshot({ path: '/tmp/tour.png' })
  await p.waitForSelector('#encounter', { state: 'hidden', timeout: 100000 })
  await p.waitForSelector('[aria-label="Fly to Local Group"][aria-current]')
  await p.click('#play')
  console.log('Resumed journey')
  await p.click('#audio')
  for (const mode of ['0', '1', '2', '3', '4', '5']) {
    await p.selectOption('#live-sound', mode)
    await p.waitForTimeout(1100)
    const peak = await p.evaluate(() => {
      const m = window.meter
      const a = new Float32Array(m.fftSize)
      m.getFloatTimeDomainData(a)
      return Math.max(...a.map(Math.abs))
    })
    console.log('Mix', mode, peak)
    assert(mode === '5' ? peak < 0.001 : peak > 0.0001 && peak < 1)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
