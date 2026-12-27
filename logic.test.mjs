import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './session.mjs'
import { join, tick, TTL } from './public/core.mjs'
class Socket extends EventTarget {
  readyState = 1
  send(txt) {
    this.last = JSON.parse(txt)
  }
  close(code) {
    this.closed = code
    this.dispatchEvent(new Event('close'))
  }
  command(cmd) {
    this.dispatchEvent(
      new MessageEvent('message', { data: JSON.stringify({ cmd }) }),
    )
  }
}
test('10 minutes after end the code, game and connected clients expire', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 })
  const room = new Session(),
    host = new Socket(),
    guest = new Socket()
  const url = new URL('https://test/room/ABCDEF?create=1')
  room.open(host, url)
  url.search = ''
  room.open(guest, url)
  host.command('start')
  room.s.delay = 0
  room.s.base.h = 0
  t.mock.timers.tick(34)
  assert.equal(room.s.end, 'lost')
  assert.equal(room.timer, null)
  assert.equal(TTL, 600000)
  t.mock.timers.tick(TTL - 1)
  assert.ok(room.s)
  guest.command('start')
  t.mock.timers.tick(1)
  assert.equal(room.s, null)
  assert.equal(room.clients.size, 0)
  assert.equal(host.closed, 4005)
  assert.equal(guest.closed, 4005)
  assert.equal(room.brains, null)
  assert.equal(room.last, null)
  const late = new Socket()
  room.open(late, url)
  assert.equal(late.closed, 4002)
})
test('capacity, host transfer, rematch cancels expiry', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 5000 })
  const r = new Session(),
    url = new URL('http://test/room/A23456?create=1')
  let players = Array.from({ length: 5 }, () => new Socket())
  for (let p of players) {
    r.open(p, url)
    url.search = ''
  }
  assert.equal(players[4].closed, 4001)
  players[0].close()
  assert.equal(r.s.host, 1)
  let host = players[1]
  host.command('start')
  r.s.delay = 0
  r.s.base.h = 0
  t.mock.timers.tick(40)
  assert.equal(r.s.end, 'lost')
  t.mock.timers.tick(599000)
  host.command('start')
  t.mock.timers.tick(2000)
  assert.ok(r.s.run)
  assert.equal(r.expires, 0)
  r.clear()
})
function solo(map, level, mode) {
  const r = { local: true, clients: new Map() },
    p = { send() {} }
  join(r, p, 'Pilot')
  p.receive(JSON.stringify({ cmd: 'config', map, level, mode }))
  p.receive('{"cmd":"start"}')
  return r
}
test('automatic fire and wave perks', () => {
  const r = solo(0, 0, 0)
  for (let i = 0; i < 60; i++) tick(r)
  assert.ok(r.s.shots.some((b) => !b.bot))
  r.s.bots = []
  r.s.left = 0
  tick(r)
  assert.ok(r.s.pick)
  r.clients.get(0).receive('{"cmd":"upgrade","i":0}')
  assert.equal(r.s.wave, 2)
  assert.equal(r.s.players[0].max, 7)
})
test('AI can reach and defeat a stationary player on every map', () => {
  for (let mode of [0, 1])
    for (let map = 0; map < 6; map++)
      for (let level = 0; level < 3; level++) {
        const r = solo(map, level, mode),
          s = r.s
        assert.equal(s.base === null, !!mode)
        for (let i = 0; i < 3600 && !s.end && !s.pick; i++) tick(r)
        assert.ok(
          s.end || s.pick,
          'stalled ' + [map, level, mode, JSON.stringify(s.bots)],
        )
      }
})
import { fleet, circle, command, ARENA_W } from './public/royale.mjs'
import { frame } from './public/core.mjs'
import { generateBRLandscape, randomName } from './public/world.mjs'
function royale(n = 2, map = 0, seed = 'TEST12') {
  const r = { clients: new Map() },
    clients = []
  for (let i = 0; i < n; i++) {
    const p = new Socket()
    join(r, p, 'Pilot' + i)
    clients.push(p)
    if (!i) p.receive(JSON.stringify({ cmd: 'config', mode: 2, map, seed }))
    p.receive(JSON.stringify({ cmd: 'choose', kind: i }))
  }
  clients[0].receive('{"cmd":"start"}')
  return r
}
test('royale spawns, capacity, circle and final outcome', () => {
  for (let i = 0; i < 60; i++) {
    const r = royale(10, i % 6, 'S' + i)
    assert.equal(r.s.run, true)
    for (const p of r.s.players) {
      assert.ok(!r.grid.has(Math.floor(p.y) * ARENA_W + Math.floor(p.x)))
      assert.ok(!r.s.drops.some((d) => Math.hypot(p.x - d.x, p.y - d.y) < 0.85))
    }
    const late = new Socket()
    join(r, late)
    assert.equal(late.closed, 4006)
  }
  for (let i = 1; i <= 6750; i++) assert.ok(circle(i) <= circle(i - 1))
  const r = royale(10)
  for (let i = 0; i <= 7200 && !r.s.end; i++) tick(r)
  assert.equal(r.s.end, 'royale')
  assert.ok(r.s.alive <= 1)
})
test('hidden tanks omitted on the wire, radar and proximity reveal them', () => {
  const r = royale(),
    [a, b] = r.s.players
  r.s.delay = 0
  Object.assign(b, r.s.bushes[0])
  Object.assign(a, { x: 2, y: 2 })
  frame(r)
  assert.equal(r.clients.get(0).last.players.length, 1)
  a.scan = 3
  frame(r)
  assert.equal(r.clients.get(0).last.players.length, 2)
  a.scan = 0
  a.x = b.x + 1
  a.y = b.y
  frame(r)
  assert.equal(r.clients.get(0).last.players.length, 2)
})
test('all skills have cooldowns and card tradeoffs expire', () => {
  const r = royale(),
    s = r.s,
    p = s.players[0]
  s.delay = 0
  for (let i = 0; i < 10; i++) {
    p.kind = i
    p.cd = 0
    command(s, p, { cmd: 'skill' })
    assert.equal(p.cd, fleet[i].cd * 30)
    const last = JSON.stringify(s)
    command(s, p, { cmd: 'skill' })
    assert.equal(JSON.stringify(s), last)
  }
  p.card = 100
  command(s, p, { cmd: 'card', i: 0 })
  assert.ok(p.slow && p.haste && !p.card)
  s.time = 179
  tick(r)
  assert.ok(s.plane)
  for (let i = 0; i < 150; i++) tick(r)
  assert.equal(s.plane, null)
  // Airdrop crate from plane stays permanently (until === 0) until collected.
  const crate = s.drops.find((d) => d.type === 1)
  assert.ok(crate && crate.until === 0)
  assert.ok(!p.slow)
})
test('BR starts at two with default tanks and refuses an eleventh slot', () => {
  for (const size of [1, 2, 10]) {
    const room = { clients: new Map() },
      host = new Socket()
    join(room, host)
    host.receive('{"cmd":"config","mode":2}')
    for (let i = 1; i < size; i++) join(room, new Socket())
    if (size === 10) {
      const extra = new Socket()
      join(room, extra)
      assert.equal(extra.closed, 4001)
    }
    host.receive('{"cmd":"start"}')
    assert.equal(room.s.run, size >= 2)
    assert.equal(room.s.players.length, size)
    assert.ok(room.s.players.every((p) => p.kind === 0))
  }
})

test('royale limits initial loot (1-3), separates rewards and removes expired items', () => {
  for (const map of [0, 1, 2, 3, 4, 5])
    for (const n of [2, 6, 10]) {
      const r = royale(n, map, 'SEED' + map),
        s = r.s
      assert.equal(s.map, map)
      assert.ok(s.drops.length >= 1 && s.drops.length <= 3)
      for (const d of s.drops) {
        assert.ok(
          s.drops.every(
            (o) => o === d || Math.hypot(o.x - d.x, o.y - d.y) >= 6,
          ),
        )
        assert.ok(
          s.bushes.every((o) => Math.hypot(o.x - d.x, o.y - d.y) >= 1.95),
        )
      }
      s.delay = 0
      s.time = 449
      tick(r)
      assert.equal(s.drops.filter((d) => d.type !== 1).length, 0)
    }
})

test('seeded maps are deterministic, night vision hides outside headlight, random names work', () => {
  const a = generateBRLandscape(3, 'ALPHA99')
  const b = generateBRLandscape(3, 'ALPHA99')
  const c = generateBRLandscape(3, 'BETA88')
  assert.deepEqual(a, b)
  assert.notDeepEqual(a.walls, c.walls)
  assert.ok(randomName().length >= 4 && randomName().length <= 16)
  // Night map (3): enemy outside tight 6.2-tile headlight is hidden; inside cone is visible; Super Flare reveals all & calls plane.
  const r = royale(2, 3, 'NIGHT1')
  const [p0, p1] = r.s.players
  r.s.delay = 0
  r.s.bushes = []
  p0.x = 10
  p0.y = 10
  p0.a = Math.PI / 2
  p1.x = 10
  p1.y = 18 // 8 tiles ahead -> beyond 6.2-tile headlight
  p1.c = 10
  p1.flash = 0
  p1.marked = 0
  p1.hidden = false
  frame(r)
  assert.equal(r.clients.get(0).last.players.length, 1)
  p1.y = 15 // 5 tiles ahead -> inside tight headlight beam
  p1.c = 10
  p1.flash = 0
  frame(r)
  assert.equal(r.clients.get(0).last.players.length, 2)
  // Move p1 far away again, then collect Super Flare (type 3)
  p1.y = 26
  p1.c = 10
  p1.flash = 0
  r.s.drops.push({ x: p0.x, y: p0.y, type: 3, until: r.s.time + 300 })
  frame(r)
  assert.ok(r.s.flare > 0)
  assert.ok(
    r.s.plane && Math.hypot(r.s.plane.x - p0.x, r.s.plane.y - p0.y) < 0.1,
  )
  assert.equal(r.clients.get(0).last.players.length, 2)
})

test('practice targets score hits, use kit skills and reset all inputs on deploy', () => {
  const r = { clients: new Map() },
    host = new Socket(),
    guest = new Socket()
  join(r, host)
  host.receive(JSON.stringify({ cmd: 'config', mode: 2, seed: 'PRACTICE' }))
  join(r, guest)
  const [a, b] = r.s.players
  assert.equal(r.s.warmup, true)
  assert.equal(r.s.targets.length, 3)
  const target = r.s.targets[0]
  r.s.shots.push({ owner: a.id, x: target.x, y: target.y, speed: 0.1, a: 0 })
  tick(r)
  assert.equal(a.practice, 1)
  host.receive('{"cmd":"choose","kind":5}')
  host.receive('{"cmd":"skill"}')
  assert.equal(a.cd, 120)
  assert.ok(!b.slow && !b.jam)
  guest.receive('{"x":-1,"fire":true}')
  const x = b.x
  tick(r)
  assert.ok(b.x < x && b.flash > 0)
  host.receive('{"cmd":"start"}')
  assert.equal(r.s.warmup, false)
  assert.ok(!r.s.targets)
  assert.equal(r.s.players[0].kind, 5)
  assert.equal(r.s.players[0].cd, 0)
  assert.ok(!r.s.players[0].practice)
  assert.deepEqual(guest.input, {})
  assert.equal(r.s.shots.length, 0)
})

test('practice spawns are open and separated across seeded biomes', () => {
  for (let map = 0; map < 6; map++) {
    const r = { clients: new Map() },
      host = new Socket()
    join(r, host)
    host.receive(
      JSON.stringify({ cmd: 'config', mode: 2, map, seed: 'GROUND' + map }),
    )
    for (let i = 1; i < 10; i++) join(r, new Socket())
    for (const p of r.s.players) {
      assert.ok(
        !r.s.walls.some(
          (w) => w.x === Math.floor(p.x) && w.y === Math.floor(p.y),
        ),
      )
      assert.ok(
        !r.s.players.some(
          (o) => p !== o && Math.hypot(p.x - o.x, p.y - o.y) < 0.72,
        ),
      )
    }
  }
})

test('warmup sleeps when idle and wakes for driving, fire and host changes', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const r = new Session(),
    host = new Socket(),
    guest = new Socket()
  const url = new URL('https://test/room/ABCDEF?create=1')
  r.open(host, url)
  assert.equal(r.timer, null)
  url.search = ''
  r.open(guest, url)
  const x = r.s.players[0].x
  host.dispatchEvent(
    new MessageEvent('message', { data: JSON.stringify({ x: 1, fire: true }) }),
  )
  t.mock.timers.tick(120)
  assert.ok(r.s.players[0].x > x)
  assert.ok(guest.last.players[0].flash > 0)
  host.dispatchEvent(new MessageEvent('message', { data: '{}' }))
  for (let i = 0; i < 60; i++) t.mock.timers.tick(34)
  assert.equal(r.timer, null)
  host.close()
  assert.equal(guest.last.host, 1)
  assert.equal(guest.last.players.length, 1)
  r.clear()
})

test('co-op support signal has a cooldown and never transfers to battle royale', () => {
  const r = { clients: new Map() },
    a = new Socket(),
    b = new Socket()
  join(r, a)
  join(r, b)
  b.receive('{"cmd":"ping"}')
  assert.ok(!r.s.players[1].ping)
  a.receive('{"cmd":"start"}')
  r.s.delay = 0
  b.receive('{"cmd":"ping"}')
  assert.equal(r.s.players[1].ping, 120)
  tick(r)
  b.receive('{"cmd":"ping"}')
  assert.equal(r.s.players[1].ping, 119)
  const br = royale()
  br.s.delay = 0
  br.clients.get(0).receive('{"cmd":"ping"}')
  assert.ok(!br.s.players[0].ping)
})

import { GRACE } from './session.mjs'
import { BR_W, BR_H } from './public/world.mjs'
function link(r, query = 'recover=1') {
  const socket = new Socket()
  socket.send = (data) => {
    const msg = JSON.parse(data)
    if (msg.ticket) socket.ticket = msg.ticket
    socket.last = msg
  }
  socket.write = (data) =>
    socket.dispatchEvent(new MessageEvent('message', { data }))
  r.open(socket, new URL('https://game/room/ABCDEF?' + query))
  return socket
}

test('private seat survives a solo reload, sleeps while empty, and expires after 60s', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const r = new Session(),
    a = link(r, 'create=1&recover=1')
  a.write('{"cmd":"config","mode":2,"seed":"ACTIVE"}')
  a.write('{"cmd":"choose","kind":4}')
  a.write('{"x":1}')
  const x = r.s.players[0].x
  assert.ok(a.ticket)
  a.close()
  assert.equal(r.timer, null)
  assert.equal(GRACE, 60000)
  t.mock.timers.tick(GRACE - 1)
  const b = link(r, 'resume=1')
  b.write(a.ticket)
  assert.equal(b.last.players[0].kind, 4)
  assert.equal(b.last.players[0].x, Math.round(x * 1000) / 1000)
  assert.equal(b.last.seed, 'ACTIVE')
  assert.ok(b.last.walls.length)
  assert.equal(r.clients.size, 1)
  t.mock.timers.tick(5)
  assert.equal(r.clients.size, 1)
  b.close()
  t.mock.timers.tick(GRACE)
  assert.equal(r.s, null)
  assert.equal(r.clients.size, 0)
  assert.equal(link(r, 'resume=1').closed, 4002)
})

test('a ticket is private, has one controller, and survives a match in progress without reviving', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const r = new Session(),
    host = link(r, 'create=1&recover=1')
  host.write('{"cmd":"config","mode":2}')
  const guest = link(r)
  assert.notEqual(host.ticket, guest.ticket)
  assert.ok(!JSON.stringify(guest.last).includes(host.ticket))
  const bad = link(r, 'resume=1')
  bad.write(crypto.randomUUID())
  assert.equal(bad.closed, 4007)
  guest.close()
  host.command('start')
  assert.ok(!r.s.run)
  const peer = link(r, 'resume=1')
  peer.write(guest.ticket)
  host.command('start')
  assert.ok(r.s.run)
  const p = r.s.players[0]
  p.h = 43
  host.write('{"x":-1}')
  host.close()
  assert.equal(r.s.host, 1)
  assert.ok(p.away)
  assert.equal(r.s.alive, 2)
  assert.deepEqual(r.clients.get(0).input, {})
  assert.equal(link(r).closed, 4006)
  const retry = link(r, 'resume=1')
  retry.write(host.ticket)
  t.mock.timers.tick(35)
  assert.equal(r.s.host, 0)
  assert.equal(p.h, 43)
  assert.equal(retry.last.players.find((p) => p.id === 0).h, 43)
  assert.ok(retry.last.walls.length && retry.last.bushes.length)
  const latest = link(r, 'resume=1')
  latest.write(retry.ticket)
  assert.equal(retry.closed, 4008)
  retry.write('{"x":1}')
  assert.deepEqual(r.clients.get(0).input, {})
  latest.write('leave')
  const afterLeave = link(r, 'resume=1')
  afterLeave.write(retry.ticket)
  assert.equal(afterLeave.closed, 4007)
  assert.equal(r.clients.size, 1)
  peer.write('leave')
  assert.equal(r.s, null)
})

test('connected players see terrain changes and reconnect gets a complete snapshot', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const r = new Session(),
    host = link(r, 'create=1&recover=1')
  host.write('{"cmd":"config","mode":2}')
  const guest = link(r)
  host.command('start')
  r.s.delay = 0
  for (const p of r.s.players) p.c = 100
  const w = r.s.walls.find((w) => w.t === 'brick')
  for (let i = 2; i >= 0; i--) {
    r.s.shots.push({
      x: w.x + 0.5,
      y: w.y + 0.5,
      speed: 0,
      age: 0,
      a: 0,
      owner: 0,
    })
    frame(r)
    assert.ok(!host.last.walls)
    assert.deepEqual(host.last.wallEdits, [[w.x, w.y, i]])
  }
  guest.close()
  const back = link(r, 'resume=1')
  back.write(guest.ticket)
  t.mock.timers.tick(35)
  assert.ok(
    back.last.walls && !back.last.walls.some((o) => w.x === o.x && w.y === o.y),
  )
  r.clear()
})

test('BR compounds have intact footprints, passable flanks and connected spawns on all biomes', () => {
  const W = BR_W,
    H = BR_H
  for (let i = 0; i < 120; i++) {
    const r = royale(10, i % 6, 'FLANK' + i),
      s = r.s
    const free = (x, y) => !r.grid.has(y * W + x)
    assert.equal(r.grid.size, s.walls.length)
    assert.ok(s.walls.length >= 320 && s.walls.length < 470)
    const sites = s.walls.filter((w) => w.art != null)
    assert.ok(sites.length >= 12)
    assert.equal(
      s.walls.filter((w) => w.t === 'building').length,
      sites.length * 4,
    )
    for (const w of sites)
      for (const d of [0, 1, W, W + 1])
        assert.equal(r.grid.get(w.y * W + w.x + d)?.t, 'building')
    assert.ok(free(Math.floor(s.targetX), Math.floor(s.targetY)))
    for (const b of s.bushes) assert.ok(free(Math.floor(b.x), Math.floor(b.y)))
    const seen = new Set([0])
    for (const k of seen) {
      const x = k % W,
        y = Math.floor(k / W)
      let paths = 0
      for (const [a, b] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (a < 0 || b < 0 || a >= W || b >= H || !free(a, b)) continue
        seen.add(b * W + a)
        paths++
      }
      assert.ok(paths >= 2, 'dead end ' + i + ' ' + k)
    }
    assert.equal(seen.size + r.grid.size, W * H)
    for (const p of s.players) {
      assert.ok(seen.has(Math.floor(p.y) * W + Math.floor(p.x)))
      assert.ok(
        s.players.every(
          (o) => p === o || Math.hypot(p.x - o.x, p.y - o.y) >= 5,
        ),
      )
    }
  }
})

test('BR steering helps a tank enter a narrow lane and stops at its wall', () => {
  const r = royale()
  r.grid.clear()
  for (let x = 4; x < 9; x++)
    for (let y of [4, 6]) r.grid.set(y * BR_W + x, { x, y, t: 'steel' })
  r.grid.set(5 * BR_W + 8, { x: 8, y: 5, t: 'steel' })
  r.s.delay = 0
  const [a, b] = r.s.players
  Object.assign(a, { x: 3.59, y: 5.2, c: 200 })
  Object.assign(b, { x: 30, y: 20, c: 200 })
  r.clients.get(0).receive('{"x":1}')
  for (let j = 0; j < 50; j++) tick(r)
  assert.ok(a.x >= 7.4 && a.x <= 7.63)
  assert.ok(a.y >= 5.37 && a.y <= 5.63)
})

import { TurretAim, screenAngle, worldAngle, wrap } from './public/aim.mjs'

test('aim projection keeps diagonal sights aligned with the flight path', () => {
  for (let i = -180; i <= 180; i++) {
    const angle = (i * Math.PI) / 180
    const yaw = worldAngle(angle)
    assert.ok(Math.abs(wrap(angle - screenAngle(yaw))) < 1e-10)
    assert.ok(
      Math.abs(
        wrap(angle - Math.atan2(56 * Math.sin(yaw), 64 * Math.cos(yaw))),
      ) < 1e-10,
    )
  }
})

test('the barrel takes the shortest arc and settles on slow and fast displays', () => {
  const rad = Math.PI / 180
  for (const fps of [30, 60, 90, 120, 144, 240]) {
    const aim = new TurretAim()
    aim.point(-170 * rad)
    let delta = 20 * rad
    for (let i = 0; i < fps / 3; i++) {
      aim.advance(worldAngle(170 * rad), 1 / fps, 1)
      const next = wrap(aim.target - aim.angle)
      assert.ok(next >= 0 && next <= delta)
      delta = next
    }
    assert.equal(delta, 0)
    aim.reset()
    aim.point(Math.PI)
    for (let i = 0; i < Math.ceil(fps * 0.15); i++) aim.advance(0, 1 / fps, 1)
    assert.ok(aim.aligned)
  }
})

test('stick rejects thumb jitter, holds its direction and resets between games', () => {
  for (const size of [72, 112, 165]) {
    const aim = new TurretAim()
    aim.stick(3, 4, size)
    assert.equal(aim.target, null)
    aim.stick(0, -size * 0.3, size)
    assert.equal(aim.target, -Math.PI / 2)
    aim.stick(-3, 3, size)
    assert.ok(!aim.stickActive)
    assert.equal(aim.target, -Math.PI / 2)
    aim.stick(size / 4, size / 4, size)
    assert.equal(aim.target, Math.PI / 4)
    aim.reset()
    assert.equal(aim.yaw, null)
    assert.equal(aim.target, null)
  }
})

test('precision steering is time-based and sensitivity changes response, not destination', () => {
  const slow = new TurretAim(),
    fast = new TurretAim()
  for (const aim of [slow, fast]) aim.point(Math.PI / 2)
  slow.advance(0, 1 / 60, 0.5)
  fast.advance(0, 1 / 60, 1.6)
  assert.ok(fast.angle > slow.angle)
  for (let i = 0; i < 60; i++) {
    slow.advance(0, 1 / 60, 0.5)
    fast.advance(0, 1 / 60, 1.6)
  }
  assert.equal(fast.yaw, slow.yaw)
  for (let i = 0; i < 30; i++) slow.advance(0, 1 / 60, 1, -1)
  for (let i = 0; i < 72; i++) fast.advance(0, 1 / 144, 1, -1)
  assert.ok(Math.abs(fast.angle - slow.angle) < 1e-10)
  assert.ok(Math.abs(fast.angle - (Math.PI / 2 - 0.825)) < 1e-10)
})
