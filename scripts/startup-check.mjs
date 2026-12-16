import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const url = process.env.TEST_URL || 'http://127.0.0.1:3000/'
  const options = { viewport: { width: 880, height: 600 } }
  if (process.env.LOGIN_FILE) {
    const [site, user, pass] = readFileSync(process.env.LOGIN_FILE, 'utf8').trim().split('\n')
    assert.equal(new URL(url).origin, new URL(site).origin)
    options.httpCredentials = {
      origin: new URL(site).origin,
      username: user.split(': ')[1],
      password: pass.split(': ')[1],
    }
  }
  const page = await browser.newPage(options)
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)))
  let release
  const delayed = new Promise((resolve) => {
    release = resolve
  })
  let pending = 0
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') {
      pending++
      await delayed
    }
    await route.continue()
  })
  const begin = Date.now()
  await page.goto(url, { waitUntil: 'commit' })
  await page.locator('#help').click()
  assert(await page.locator('#guide').isVisible())
  assert(pending > 0)
  console.log('Help responds in', Date.now() - begin, 'ms with', pending, 'requests held')
  await page.locator('#close').click()
  await page.locator('#play').click()
  await page.waitForSelector('#play[aria-label="Play ascent"]')
  await page.locator('#rate').click()
  await page.locator('#speeds button:last-child').click()
  assert.equal(await page.locator('#rateText').textContent(), '4×')
  console.log('Pause and speed controls work with every secondary request held')
  release()
  await page.waitForTimeout(1200)
  console.log('Loaded', await page.evaluate(() => document.readyState), errors)
  await page.locator('#next').click()
  await page.waitForSelector('[aria-label="Fly to Low Earth orbit"][aria-current]')
  assert.deepEqual(errors, [])
  console.log('Reached orbit')
} finally {
  await browser.close()
}
