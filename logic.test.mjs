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
