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
    // Sample the real output graph in headless Chrome, including engine loops.
    await p.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (target, ...args) {
        if (target instanceof AudioDestinationNode) {
          const meter = this.context.createAnalyser()
          connect.call(this, meter)
          window.audioMeter = meter
        }
        return connect.call(this, target, ...args)
      }
      window.clips = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.clips.push({ time: this.buffer?.duration, loop: this.loop })
        return start.apply(this, args)
      }
    })
    await p.goto(url)
    await p.waitForSelector('#status:not(:empty)')
    await p.evaluate(() => document.fonts.ready)
    return p
  }
  const shot = (p, name) => p.screenshot({ path: '/tmp/tank-' + name + '.png' })
  try {
    const p = await page(1366, 768)
    await shot(p, 'home')
    await p.click('#settings')
    await p.fill('#nickname', 'Pilot 1')
    await p.fill('#set-sensitivity', '115')
    await p.uncheck('#guideLine')
    await p.waitForFunction(() => {
      if (!window.audioMeter) return false
      const samples = new Float32Array(audioMeter.fftSize)
      audioMeter.getFloatTimeDomainData(samples)
      return samples.some((sample) => Math.abs(sample) > 0.001)
    })
    await p.click('#ok')
    await p.click('#guide')
    await p.click('#got')
    await p.click('#solo')
    await p.waitForTimeout(400)
    await shot(p, 'config')
    await p.click('#go')
    await p.waitForTimeout(2600)
    await shot(p, 'game')
    await p.keyboard.down('KeyD')
    await p.waitForFunction(() =>
      clips.some((c) => c.loop && c.time > 4 && c.time < 5),
    )
    await p.keyboard.up('KeyD')
    assert.ok(
      await p.evaluate(
        () => clips.filter((c) => c.loop && c.time > 15).length >= 2,
      ),
    )
    console.log('Web Audio output, menu, map music and moving engine OK')
    await p.keyboard.press('Escape')
    await p.click('#resume')
    await p.click('#pause')
    await p.click('#leave')
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await p.context().setOffline(true)
    await p.reload()
    await p.click('#settings')
    assert.equal(await p.inputValue('#set-sensitivity'), '115')
    assert.equal(await p.isChecked('#guideLine'), false)
    await p.check('#guideLine')
    await p.click('#ok')
    await p.click('#solo')
    await p.click('[data-key=mode][data-v="1"]')
    await p.click('[data-key=map][data-v="2"]')
    await p.click('#go')
    await p.waitForTimeout(350)
    await shot(p, 'snow')
    const offlineAudio = await p.evaluate(async () => {
      const version = (await caches.keys()).find((name) =>
        name.startsWith('tank-front-'),
      )
      const tracks = (await (await caches.open(version)).keys()).filter((r) =>
        r.url.endsWith('.mp3'),
      )
      for (const track of tracks) {
        const buffer = await audioMeter.context.decodeAudioData(
          await (await fetch(track)).arrayBuffer(),
        )
        if (!buffer.getChannelData(0).some((v) => Math.abs(v) > 0.01))
          throw Error('silent audio')
      }
      return tracks.length
    })
    assert.equal(offlineAudio, 15)
    console.log('Offline MP3 files decoded:', offlineAudio)
    await p.click('#pause')
    await p.click('#leave')
    await p.context().setOffline(false)
    console.log('solo, settings, offline reload OK')
    const m = await page(390, 844, true)
    await shot(m, 'phone')
    await m.waitForSelector('#rotate[open]')
    await m.setViewportSize({ width: 844, height: 390 })
    await m.waitForSelector('#rotate', { state: 'hidden' })
    await m.click('#settings')
    await m.locator('#set-zoom').fill('120')
    await m.locator('#set-stick').fill('125')
    await m.waitForTimeout(240)
    await shot(m, 'mobsettings')
    await m.click('#ok')
    await m.click('#solo')
    await m.waitForTimeout(240)
    await shot(m, 'phoneconfig')
    await m.click('#go')
    await m.waitForTimeout(2400)
    await shot(m, 'mobZoom')
    const padSize = (await m.locator('#aim').boundingBox()).width
    assert.ok(padSize > 130)
    await m.setViewportSize({ width: 390, height: 844 })
    await m.waitForSelector('#rotate[open]')
    await shot(m, 'portrait')
    await m.setViewportSize({ width: 844, height: 390 })
    await m.waitForSelector('#rotate', { state: 'hidden' })
    await m.waitForSelector('#resume')
    await m.click('#leave')
    await p.click('#create')
    await p.click('[data-key=map][data-v="1"]')
    await p.click('#go')
    await p.waitForSelector('#qr')
    await p.waitForTimeout(400)
    await shot(p, 'room')
    const code = await p.innerText('.roomCode')
    if (process.env.DECODE) {
      const data = await p.evaluate(() => {
        let el = document.querySelector('#qr')
        return [
          Array.from(
            el.getContext('2d').getImageData(0, 0, el.width, el.height).data,
          ),
          el.width,
        ]
      })
      assert.equal(
        require(process.env.DECODE)(
          Uint8ClampedArray.from(data[0]),
          data[1],
          data[1],
        ).data,
        new URL('/?room=' + code, url).href,
      )
    }
    await m.goto(new URL('/?room=' + code, url).href)
    assert.equal(await m.inputValue('#code'), code)
    await m.click('#go')
    await m.waitForSelector('#qr')
    await p.waitForSelector('text=Phòng chờ · 2/4')
    await p.click('#start')
    await m.waitForSelector('#warmupBar', { state: 'hidden' })
    await m.setViewportSize({ width: 844, height: 390 })
    await m.waitForTimeout(2300)
    await p.waitForSelector('#ping:enabled')
    await p.click('#ping')
    await p.waitForSelector('#ping:disabled')
    await shot(m, 'mobile')
    await p.click('#pause')
    await m.waitForSelector('#leave')
    await p.click('#leave')
    await m.click('#resume')
    await m.click('#pause')
    await m.click('#leave')
    await m.click('#enter')
    await m.fill('#code', code)
    await m.click('#go')
    await m.waitForSelector('#toast:not(:empty)')
    console.log(await m.innerText('#toast'))
    console.log('lobby, share, co-op, host switch OK')
    assert.equal(errors.length, 0)
  } finally {
    await b.close()
  }
})()
