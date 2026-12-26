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
    p.setDefaultTimeout(11000)
    p.on('pageerror', (e) => {
      console.log(e.message)
      errors.push(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    p.on('websocket', (ws) =>
      ws.on('framereceived', ({ payload }) => {
        if (!ws.url().includes('/room/')) return
        const value = JSON.parse(payload)
        if (value.players) p.state = value
      }),
    )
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
    const until = async (fn) => {
      const start = Date.now()
      while (!fn()) {
        if (Date.now() - start > 4600)
          throw Error('No practice movement or shot in peer frames')
        await p.waitForTimeout(40)
      }
    }
    const pilot = (page, index) =>
      page.state.players.find((t) => t.id === index)
    // Reproduce a lone host on localhost, before a second socket wakes the room.
    await until(() => p.state?.warmup && p.state.mode === 2)
    assert.equal(p.state.players.length, 1)
    assert.equal(p.state.targets.length, 3)
    await p.waitForSelector('text=Phòng chờ · 1/10')
    assert.ok(await p.isVisible('#qr'))
    assert.ok(await p.isDisabled('#start'))
    await p.waitForTimeout(400)
    const firstX = pilot(p, 0).x
    await p.keyboard.down('KeyA')
    await p.keyboard.down('Space')
    await until(() => pilot(p, 0).x < firstX - 0.25 && pilot(p, 0).flash > 0)
    await p.keyboard.up('KeyA')
    await p.keyboard.up('Space')
    await shot(p, 'practice-solo')
    await p.waitForTimeout(350)
    const resting = pilot(p, 0).x
    await p.waitForTimeout(650)
    assert.equal(pilot(p, 0).x, resting)
    await p.keyboard.down('KeyD')
    await until(() => pilot(p, 0).x > resting + 0.23)
    await p.keyboard.up('KeyD')
    console.log(
      'Solo practice, fire, stop and resume OK',
      firstX,
      resting,
      pilot(p, 0).x,
    )
    const code = await p.innerText('.roomCode')
    await m.goto(new URL('/?room=' + code, url).href)
    await m.click('#go')
    await m.waitForSelector('#garage')
    await p.waitForSelector('text=Phòng chờ · 2/10')
    await p.waitForSelector('#start:enabled')
    await p.click('#bigQR')
    await p.waitForSelector('#inviteQR')
    await p.click('#dismiss')
    await p.click('#openLobby')
    await p.waitForSelector('#team .slot:nth-of-type(2)')
    await p.click('#openLobby')
    // Observe authoritative frames from the other client, not DOM animation.
    await until(() => m.state?.players.length === 2)
    const x0 = pilot(m, 0).x
    await p.keyboard.down('KeyD')
    await p.keyboard.down('Space')
    await until(() => pilot(m, 0).x > x0 + 0.25 && pilot(m, 0).flash > 0)
    await p.keyboard.up('KeyD')
    await p.keyboard.up('Space')
    await p.keyboard.press('q')
    await until(() => pilot(m, 0).cd > 0)
    const touch = await m.context().newCDPSession(m)
    const sticks = await Promise.all(
      ['#move', '#aim'].map(async (selector, index) => {
        const rect = await m.locator(selector).boundingBox()
        return {
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          id: index + 1,
        }
      }),
    )
    const x1 = pilot(p, 1).x
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: sticks,
    })
    sticks[0].x -= 27
    sticks[1].y -= 27
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: sticks,
    })
    await until(() => pilot(p, 1).x < x1 - 0.23 && pilot(p, 1).flash > 0)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await m.waitForTimeout(300)
    const stopped = pilot(p, 1).x
    await m.waitForTimeout(230)
    assert.equal(pilot(p, 1).x, stopped)
    assert.ok(await m.isVisible('#qr'))
    console.log(
      'Live QR, desktop input, skill and multi-touch practice verified by peer',
    )
    await shot(p, 'brroom')
    await p.click('#garage')
    await shot(p, 'fleet')
    await p.click('#choose')
    await m.click('#garage')
    await m.click('#unit3')
    await shot(m, 'fleetmobile')
    await m.click('#choose')
    await m.waitForTimeout(380)
    await shot(m, 'mroom')
    await p.click('#start')
    await m.waitForSelector('#warmupBar', { state: 'hidden' })
    await m.waitForSelector('#skill:enabled')
    await m.click('#skill')
    await p.keyboard.press('q')
    await p.waitForSelector('#skill:disabled')
    await p.waitForTimeout(930)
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
