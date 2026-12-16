import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
// Run against Vite dev so we can advance the actual flight in fixed steps.
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 560, height: 400 } })
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(process.env.TEST_URL || 'http://localhost:3000')
  await p.click('#black-hole')
  await p.evaluate(async () => {
    const moduleURL = performance
      .getEntriesByType('resource')
      .find((e) => new URL(e.name).pathname === '/src/hole.ts').name
    const { hole } = await import(moduleURL)
    if (!hole.active) throw Error('Not in black hole mode')
    window.hole = hole
    hole.enter(true)
    hole.update(12)
    hole.wheel(200)
    hole.update(0.1)
    if (!hole.guided || hole.r >= 14) throw Error('Guided zoom failed')
    document.querySelector('#fall').click()
    if (hole.guided || !hole.plunging) throw Error('Did not branch into free fall')
    hole.stop()
    hole.r = 14
  })
  await p.waitForFunction(() => window.hole.alpha === 1)
  await p.click('#look')
  await p.mouse.move(250, 210)
  await p.mouse.down()
  await p.mouse.move(300, 210)
  await p.mouse.up()
  assert.notEqual(await p.evaluate(() => window.hole.yaw), 0)
  await p.click('#look')
  await p.evaluate(() => {
    const h = window.hole
    h.wheel(200)
    h.update(0.1)
    if (h.r >= 14) throw Error('approach failed')
    h.stop()
    const near = h.r
    h.wheel(-200)
    h.update(0.1)
    if (h.r <= near) throw Error('retreat failed')
    h.stop()
    h.r = 1.001
  })
  if (process.env.CAPTURE) await p.screenshot({ path: '/tmp/hover.png' })
  await p.click('#fall')
  await p.waitForFunction(() => window.hole.inside)
  await p.keyboard.press('Escape')
  await p.keyboard.press('s')
  await p.mouse.wheel(0, -500)
  const elapsed = await p.evaluate(() => {
    const h = window.hole
    if (!h.active || !h.inside) throw Error('escaped horizon')
    let ticks = 0
    while (!h.ended && ticks < 310) {
      const r = h.r
      h.stop()
      h.wheel(-500)
      h.update(0.1)
      if (h.r >= r) throw Error('failed inward motion')
      ticks++
    }
    return ticks / 10
  })
  assert(elapsed > 20 && elapsed < 29)
  await p.click('#again')
  await p.click('#leave')
  assert(await p.locator('#play').isVisible())
  assert.deepEqual(errors, [])
  console.log('Orbit view, approach, retreat, crossing, inward fall and replay passed')
} finally {
  await b.close()
}
