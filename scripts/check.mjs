import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 920, height: 620 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url() + ' ' + r.status())
  })
  const url = process.env.TEST_URL || 'http://127.0.0.1:3000/'
  if (process.env.TEST_OFFLINE) {
    await page.context().setOffline(true)
    page.on('request', (req) => {
      if (req.url().startsWith('http')) errors.push(req.url())
    })
    await page.setContent(readFileSync('Parallax.html', 'utf8'))
  } else {
    await page.goto(url, { waitUntil: 'load' })
  }
  await page.waitForSelector('#scale button')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.waitForFunction(
    () => Number(document.querySelector('#amount').textContent.replace(',', '')) > 2675
  )
  if (process.env.TEST_CAPTURE) {
    await page.waitForSelector('#scale button')
    await page.screenshot({ path: process.env.TEST_CAPTURE })
  }
  const text = (s) => page.locator(s).textContent()
  const waitForStop = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    )
    await page.waitForSelector('#play[aria-label="Play ascent"]', { timeout: 30000 })
    assert.equal(await text('[aria-current]'), name)
    console.log(name, await text('#amount'), await text('#unit'))
  }
  await page.waitForSelector('#scale button')
  assert.equal(await page.locator('#scale button').count(), 10)
  await page.click('#play')
  await waitForStop('Earth surface')
  await page.click('#help')
  assert(await page.locator('#guide').isVisible())
  await page.keyboard.press('Escape')
  await page.click('#help')
  await page.click('#about')
  await page.waitForSelector('#intro[open]')
  await page.keyboard.press('End')
  assert.equal(await text('[aria-current]'), 'Earth surface')
  await page.click('#enter')
  await page.click('#audio')
  assert.equal(await page.getAttribute('#audio', 'aria-pressed'), 'true')
  await page.click('#audio')
  await page.click('#rate')
  await page.click('#speeds button:last-child')
  assert.equal(await text('#rateText'), '4×')
  await page.click('#next')
  await waitForStop('Low Earth orbit')
  await page.click('[aria-label="Fly to Moon"]')
  await waitForStop('Moon')
  await page.click('[aria-label="Approach Moon"]')
  await waitForStop('Moon')
  assert.equal(await text('#measure'), 'Moon')
  await page.click('[aria-label="Fly to Solar system"]')
  await waitForStop('Solar system')
  await page.click('[aria-label="Approach Saturn"]')
  await waitForStop('Solar system')
  assert.equal(await text('#measure'), 'Saturn')
  await page.click('[aria-label="Fly to Milky Way"]')
  await waitForStop('Milky Way')
  await page.keyboard.press('End')
  await waitForStop('Observable universe')
  assert.equal(await text('#amount'), '46.5')
  await page.mouse.move(405, 255)
  await page.mouse.wheel(0, -110)
  await page.waitForFunction(() => document.querySelector('#amount').textContent !== '46.5')
  await page.keyboard.press('Home')
  await waitForStop('Earth surface')
  await page.keyboard.down('w')
  await page.waitForFunction(() => document.querySelector('#unit').textContent === 'km')
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await page.waitForFunction(() => document.querySelector('#unit').textContent === 'm')
  await page.keyboard.up('s')
  await page.mouse.down()
  await page.mouse.move(520, 260, { steps: 3 })
  await page.mouse.up()
  await page.keyboard.down('r')
  await page.waitForTimeout(720)
  await page.keyboard.up('r')
  await page.keyboard.press('h')
  assert(await page.locator('body.clean').count())
  await page.keyboard.press('h')
  assert.deepEqual(errors, [])
  console.log('Flight controls passed')
} finally {
  await browser.close()
}
