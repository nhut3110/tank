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
    const context = await b.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    })
    const p = await context.newPage()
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
        if (value.id != null) p.playerId = value.id
        if (value.players) {
          if (value.walls) p.snapshots = (p.snapshots || 0) + 1
          p.state = value
        }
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
    const locationX = pilot(p, 0).x
    await p.reload()
    await p.waitForSelector('#garage')
    assert.equal(await p.innerText('.roomCode'), code)
    assert.equal(p.playerId, 0)
    assert.equal(p.state.players.length, 1)
    assert.ok(Math.abs(pilot(p, 0).x - locationX) < 1)
    await p.goto('about:blank')
    await p.goBack()
    await p.waitForSelector('#garage')
    assert.equal(await p.innerText('.roomCode'), code)
    assert.equal(p.state.players.length, 1)
    await p.context().setOffline(true)
    await p.waitForSelector('#panel[data-page=wait]')
    await p.context().setOffline(false)
    await p.waitForSelector('#garage')
    assert.equal(await p.innerText('.roomCode'), code)
    assert.equal(p.playerId, 0)
    console.log(
      'Solo host restored after reload, back navigation and network loss',
    )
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
    await p.keyboard.down('ArrowRight')
    await p.keyboard.down('ArrowUp')
    const diagonal = Math.atan2(-64, 56)
    await until(() => Math.abs(pilot(m, 0).a - diagonal) < 0.006)
    await p.keyboard.up('ArrowUp')
    await p.keyboard.up('ArrowRight')
    await p.waitForTimeout(160)
    assert.ok(Math.abs(pilot(m, 0).a - diagonal) < 0.006)
    await p.keyboard.down('Shift')
    await p.keyboard.down('ArrowRight')
    await until(() => pilot(m, 0).a > diagonal + 0.08)
    await p.keyboard.up('ArrowRight')
    await p.keyboard.up('Shift')
    assert.ok(pilot(m, 0).a < -0.01)
    const field = await p.locator('#field').boundingBox()
    await p.mouse.move(
      field.x + field.width * 0.72,
      field.y + field.height * 0.46,
    )
    await p.waitForTimeout(400)
    const before = pilot(m, 0).a
    assert.ok(before < -0.1 && before > -0.95)
    await p.keyboard.down('KeyS')
    await until(() => pilot(m, 0).a < before - 0.07)
    await p.keyboard.up('KeyS')
    console.log(
      'Diagonal, keyboard trim and stationary mouse tracking verified by peer',
    )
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
    const pointer = sticks[1]
    pointer.y += 27
    const finger = (type) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: [pointer] })
    await finger('touchStart')
    pointer.x += 24
    pointer.y -= 24
    await finger('touchMove')
    await until(() => Math.abs(pilot(p, 1).a - diagonal) < 0.006)
    await shot(m, 'aiming')
    pointer.x -= 26
    pointer.y += 26
    await finger('touchMove')
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await m.waitForTimeout(600)
    assert.ok(Math.abs(pilot(p, 1).a - diagonal) < 0.006)
    await m.touchscreen.tap(233, 152)
    await until(() => pilot(p, 1).a < -2 && pilot(p, 1).flash > 0)
    console.log('Stick precision, centre hold and tap-to-aim verified by peer')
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
    const snapshots = m.snapshots
    const drop = pilot(m, 1)
    await m.reload()
    await m.waitForSelector('#skill')
    await until(() => m.snapshots > snapshots && m.state?.run)
    assert.equal(m.playerId, 1)
    assert.equal(pilot(m, 1).kind, 3)
    assert.equal(pilot(m, 1).x, drop.x)
    assert.equal(pilot(m, 1).y, drop.y)
    assert.equal(m.state.alive, 2)
    await m.waitForSelector('#skill:enabled')
    await m.click('#skill')
    await p.keyboard.press('q')
    await p.waitForSelector('#skill:disabled')
    await p.waitForTimeout(930)
    await shot(p, 'br')
    await shot(m, 'brmobile')
    await p.reload()
    await p.waitForSelector('#radar')
    assert.equal(p.playerId, 0)
    assert.equal(p.state.host, 0)
    assert.ok(p.state.run && p.state.alive === 2)
    assert.ok(pilot(p, 0).cd > 0)
    console.log(
      'In-game mobile and host reload restored pilot, position, host and cooldown',
    )
    await m.click('#pause')
    await m.click('#leave')
    await p.waitForSelector('#again')
    await p.click('#again')
    await p.waitForSelector('#garage')
    const reopened = await p.context().newPage()
    reopened.setDefaultTimeout(11000)
    await p.goto('about:blank')
    await reopened.goto(url)
    await reopened.click('#returnRoom')
    await reopened.waitForSelector('#garage')
    assert.equal(await reopened.innerText('.roomCode'), code)
    await reopened.click('#leave')
    await reopened.reload()
    await reopened.waitForSelector('#create')
    assert.equal(await reopened.isVisible('#returnRoom'), false)
    console.log('Manual return from another tab and explicit leave OK')
    assert.equal(errors.length, 0)
    console.log('BR OK')
  } finally {
    await b.close()
  }
})()
