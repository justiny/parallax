import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-400))
  })
  await p.goto(process.env.TEST_URL || 'http://localhost:3000')
  await p.click('#help')
  await p.click('#about')
  await p.waitForSelector('#intro[open]')
  await p.selectOption('#intro-graphics', 'high')
  await p.selectOption('#intro-sound', '5')
  if (process.env.CAPTURE) await p.screenshot({ path: '/tmp/mobile-sharp.png' })
  await p.click('#shortcut')
  await p.waitForSelector('#encounter')
  await p.waitForFunction(() => Number(document.querySelector('#distance').textContent) < 62)
  const size = () => p.locator('#space').evaluate((c) => [c.width, c.height])
  const [highWidth, highHeight] = await size()
  assert(highWidth * highHeight > 140000)
  await p.click('#helmet')
  assert.equal(await p.inputValue('#graphics'), 'high')
  await p.selectOption('#graphics', 'auto')
  await p.waitForFunction((w) => document.querySelector('#space').width < w, highWidth)
  console.log('Moving lens dimensions', highWidth, highHeight, await size())
  assert.equal(await p.inputValue('#intro-graphics'), 'auto')
  console.log('High detail and automatic scaling passed')
  await p.setViewportSize({ width: 680, height: 410 })
  await p.waitForFunction(
    () => document.querySelector('#space').width > document.querySelector('#space').height
  )
  await p.click('#leave')
  await p.click('#audio')
  await p.selectOption('#graphics', 'high')
  await p.waitForFunction(() => document.querySelector('#space').width === 1020)
  assert.deepEqual(await size(), [1020, 615])
  assert.deepEqual(errors, [])
  console.log('High-DPI resize and graphics options passed')
} finally {
  await b.close()
}
