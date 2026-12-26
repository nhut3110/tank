const { chromium } = require('playwright-core'),
  assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    channel: 'chrome',
    args: process.env.TANK_DNS
      ? ['--host-resolver-rules=MAP tank.mndp.cloud ' + process.env.TANK_DNS]
      : [],
  })
  const url = process.env.URL || 'http://localhost:4174',
    errors = []
  const page = async (width, height, touch = false) => {
    const p = await b.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    })
    p.setDefaultTimeout(6500)
    p.on('pageerror', (e) => {
      console.log(e.message)
      errors.push(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    await p.goto(url)
    await p.waitForSelector('#status:not(:empty)')
    await p.evaluate(() => document.fonts.ready)
    return p
  }
  const shot = (p, name) => p.screenshot({ path: '/tmp/tank-' + name + '.png' })
  try {
    const p = await page(1280, 740),
      m = await page(844, 390, true)
    await p.click('#create')
    await p.click('[data-key=mode][data-v="2"]')
    await p.click('#go')
    await p.waitForSelector('#garage')
    const code = await p.innerText('.roomCode')
    await m.goto(new URL('/?room=' + code, url).href)
    await m.click('#go')
    await m.waitForSelector('#garage')
    await p.waitForSelector('text=Phòng chờ · 2/10')
    await p.waitForSelector('#start:enabled')
    await shot(p, 'brroom')
    await p.click('#garage')
    await shot(p, 'fleet')
    await p.click('#choose')
    await m.click('#garage')
    await m.click('#unit3')
    await shot(m, 'fleetmobile')
    await m.click('#choose')
    await p.click('#start')
    await m.waitForSelector('#skill:enabled')
    await m.click('#skill')
    await p.keyboard.press('q')
    await p.waitForSelector('#skill:disabled')
    await shot(p, 'br')
    await shot(m, 'brmobile')
    await m.click('#pause')
    await m.click('#leave')
    await p.waitForSelector('#again')
    await p.click('#again')
    await p.waitForSelector('#garage')
    assert.equal(errors.length, 0)
    console.log('BR OK')
  } finally {
    await b.close()
  }
})()
