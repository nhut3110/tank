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
  assert.equal(r.s.players[0].max, 8)
})
test('AI can reach and defeat a stationary player on every map', () => {
  for (let mode of [0, 1])
    for (let map = 0; map < 3; map++)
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
import { fleet, circle, command } from './public/royale.mjs'
import { frame } from './public/core.mjs'
function royale(n = 2, map = 0) {
  const r = { clients: new Map() },
    clients = []
  for (let i = 0; i < n; i++) {
    const p = new Socket()
    join(r, p, 'Pilot' + i)
    clients.push(p)
    if (!i) p.receive(JSON.stringify({ cmd: 'config', mode: 2, map }))
    p.receive(JSON.stringify({ cmd: 'choose', kind: i }))
  }
  clients[0].receive('{"cmd":"start"}')
  return r
}
test('royale spawns, capacity, circle and final outcome', () => {
  for (let i = 0; i < 100; i++) {
    const r = royale(10)
    assert.equal(r.s.run, true)
    for (const p of r.s.players) {
      assert.ok(!r.grid.has(Math.floor(p.y) * 42 + Math.floor(p.x)))
      assert.ok(!r.s.drops.some((d) => Math.hypot(p.x - d.x, p.y - d.y) < 0.8))
    }
    const late = new Socket()
    join(r, late)
    assert.equal(late.closed, 4006)
  }
  for (let i = 1; i <= 3600; i++) assert.ok(circle(i) <= circle(i - 1))
  const r = royale(10)
  for (let i = 0; i <= 3800 && !r.s.end; i++) tick(r)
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
  s.time = 119
  tick(r)
  assert.ok(s.plane)
  for (let i = 0; i < 150; i++) tick(r)
  assert.equal(s.plane, null)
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

test('royale limits initial loot, separates rewards and removes expired items', () => {
  for (const map of [0, 1, 2])
    for (const n of [2, 6, 10]) {
      const r = royale(n, map),
        s = r.s
      assert.equal(s.map, map)
      assert.ok(s.drops.length <= (n === 2 ? 2 : n === 6 ? 3 : 4))
      assert.ok(s.drops.length > 0)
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
      s.time = 659
      tick(r)
      assert.equal(s.drops.length, 0)
    }
})
