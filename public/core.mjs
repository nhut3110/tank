import { command, startBR, stepBR, broadcast, fleet } from './royale.mjs'
export const TTL = 600000
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)
const options = (v, max = 2) =>
  Number.isInteger(v) && v >= 0 && v <= max ? v : 0
const name = (v) =>
  typeof v === 'string'
    ? v
        .replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '')
        .trim()
        .slice(0, 16)
    : ''
export function terrain(map, mode) {
  const walls = []
  function row(x, y, n, t = 'brick', vertical = false) {
    for (let i = 0; i < n; i++)
      walls.push({
        x: x + (vertical ? 0 : i),
        y: y + (vertical ? i : 0),
        t,
        h: t == 'brick' ? 3 : 99,
      })
  }
  for (let side of [0, 1]) {
    const X = (x, n = 1) => (side ? 21 - x - n : x)
    if (map === 0) {
      // Two small groves shelter the approach to the river.
      row(X(2, 2), 2, 2, 'tree')
      row(X(3), 3, 1, 'rock')
      row(X(5, 2), 2, 2)
      row(X(6), 3, 1, 'steel')
      row(X(1, 3), 5, 3, 'water')
      row(X(1, 2), 6, 2, 'water')
      row(X(5, 2), 6, 2)
      row(X(5), 5, 1)
      row(X(2), 8, 1, 'tree')
      row(X(2), 9, 1, 'rock')
      row(X(4, 2), 10, 2, 'brick')
      row(X(9), 5, 1, 'steel')
      row(X(8), 8, 1, 'tree')
    } else if (map === 1) {
      row(X(1, 2), 2, 2, 'rock')
      row(X(2), 3, 1, 'rock')
      row(X(5, 2), 2, 2)
      row(X(3), 5, 2, 'brick', true)
      row(X(4), 6, 1, 'steel')
      row(X(0, 2), 8, 2, 'rock')
      row(X(6), 5, 2, 'rock', true)
      row(X(7), 6, 1, 'rock')
      row(X(6, 2), 8, 2)
      row(X(3, 2), 10, 2, 'rock')
      row(X(8), 3, 1, 'steel')
    } else {
      row(X(2), 1, 2, 'tree', true)
      row(X(3), 2, 1, 'rock')
      row(X(4, 3), 3, 3, 'water')
      row(X(5, 2), 4, 2, 'water')
      row(X(8), 1, 1, 'rock')
      row(X(8), 2, 1, 'tree')
      row(X(1, 2), 6, 2, 'brick')
      row(X(1), 7, 1, 'steel')
      row(X(5, 3), 7, 3)
      row(X(7, 3), 5, 3, 'water')
      row(X(4), 9, 2, 'rock', true)
      row(X(3), 10, 1, 'tree')
      row(X(0, 2), 10, 2)
    }
    if (!mode) row(X(9), 11, 2, 'brick', true)
  }
  if (!mode) row(9, 10, 3)
  if (map === 1) {
    row(8, 4, 5)
    row(10, 5, 2, 'steel', true)
  } else if (map === 2) {
    row(9, 8, 3)
    row(10, 3, 1, 'steel')
  } else {
    row(9, 2, 3)
    row(9, 6, 3)
  }
  return walls
}
export function spawn(id, nick) {
  return {
    id,
    name: nick || 'Lính ' + (id + 1),
    x: [7.5, 13.5, 6.5, 14.5][id],
    y: 10.5,
    h: 6,
    max: 6,
    c: 0,
    a: -Math.PI / 2,
    b: -Math.PI / 2,
    rapid: 0,
    rate: 0,
    speed: 0,
    shield: 0,
  }
}
function reset(r, k) {
  let map = options(k.map),
    mode = options(k.mode, r.local ? 1 : 2),
    level = options(k.level)
  let players = Array.from(r.clients, ([i, w]) => ({
    ...spawn(i, w.nick),
    kind: w.kind ?? 0,
    ready: true,
  }))
  r.s = {
    map,
    mode,
    level,
    players,
    walls: terrain(map, mode),
    base: mode ? null : { x: 10.5, y: 11.5, h: 8 },
    bots: [],
    shots: [],
    fx: [],
    drops: [],
    wave: 1,
    kills: 0,
    run: false,
    pause: false,
    end: '',
    time: 0,
    left: 0,
  }
  r.brains = new Map()
  r.grid = null
  r.last = null
  r.expires = 0
  r.revision = (r.revision || 0) + 1
}
function addWave(s) {
  s.shots = []
  s.fx = []
  s.delay = 60
  s.left = 3 + s.wave + 2 * (s.players.length - 1) + s.level
  for (let p of s.players) {
    Object.assign(p, {
      x: spawn(p.id).x,
      y: 10.5,
      h: Math.min(p.max, Math.max(2, p.h) + 1),
      shield: 75,
      c: 0,
    })
  }
  if (s.base) s.base.h = Math.min(8, s.base.h + 1)
}
function reinforce(s) {
  let count = Math.min(
    s.left,
    Math.min(7, 3 + s.level + s.players.length + Math.floor(s.wave / 3)),
  )
  for (let i = 0; i < count; i++) {
    const x = [0.5, 7.5, 13.5, 20.5, 4.5, 16.5, 10.5][(i + s.time) % 7]
    const role =
      !s.mode && i === count - 1 && count > 1
        ? 'siege'
        : i % 2
          ? 'flank'
          : 'hunt'
    const h = role === 'siege' ? 3 : s.wave >= 4 ? 3 : 2
    s.bots.push({
      id: i + 10,
      x,
      y: 0.55,
      bot: true,
      a: Math.PI / 2,
      b: Math.PI / 2,
      role,
      h,
      max: h,
      c: 30 + i * 5,
    })
  }
  s.left -= count
}
function tile(r, x, y) {
  if (!r.grid) {
    r.grid = new Array(273)
    for (let w of r.s.walls) r.grid[w.y * 21 + w.x] = w
  }
  return r.grid[Math.floor(y) * 21 + Math.floor(x)]
}
function free(r, t, x, y) {
  if (x < 0.4 || x > 20.6 || y < 0.4 || y > 12.6) return false
  for (let a of [-0.37, 0.37])
    for (let b of [-0.37, 0.37]) if (tile(r, x + a, y + b)) return false
  const near = (o) =>
    o !== t && o.h && (o.x - x) ** 2 + (o.y - y) ** 2 < 0.72 ** 2
  return !(
    (r.s.base && near(r.s.base)) ||
    r.s.players.some(near) ||
    r.s.bots.some(near)
  )
}
function move(r, t, a, v) {
  let x = t.x,
    y = t.y,
    dx = Math.cos(a) * v,
    dy = Math.sin(a) * v
  if (free(r, t, x + dx, y)) t.x += dx
  if (free(r, t, t.x, y + dy)) t.y += dy
  t.b = a
  return Math.abs(t.x - x) + Math.abs(t.y - y) > 0.003
}
function fire(s, t) {
  t.c = t.bot
    ? [70, 54, 41][s.level] + Math.floor(Math.random() * 15)
    : t.rapid
      ? 4
      : 10 - t.rate
  s.shots.push({ x: t.x, y: t.y, a: t.a, bot: !!t.bot })
}
// Straight shots pass over rivers, never through cover.
function obstruction(r, u, v) {
  const n = Math.ceil(dist(u, v) * 6)
  for (let i = 1; i < n; i++) {
    const w = tile(r, u.x + ((v.x - u.x) * i) / n, u.y + ((v.y - u.y) * i) / n)
    if (w && w.t !== 'water') return w
  }
}
// Flood open cells to find a firing position. Flankers favor a side approach.
function route(r, t, target) {
  const start = Math.floor(t.y) * 21 + Math.floor(t.x),
    q = [start],
    parent = new Int16Array(273).fill(-1)
  parent[start] = start
  let best = start,
    cost = Infinity
  for (let j = 0; j < q.length; j++) {
    const k = q[j],
      x = k % 21,
      y = Math.floor(k / 21),
      p = { x: x + 0.5, y: y + 0.5 },
      d = dist(p, target)
    const penalty =
      t.role === 'flank' ? Math.max(0, 3 - Math.abs(p.x - target.x)) : 0
    if (d < 7 && !obstruction(r, p, target) && d > 1.6 && penalty < 0.3) {
      best = k
      break
    }
    if (d + penalty < cost) {
      best = k
      cost = d + penalty
    }
    for (let next of [
      k + 21,
      k + (t.id % 2 ? 1 : -1),
      k + (t.id % 2 ? -1 : 1),
      k - 21,
    ]) {
      if (
        next < 0 ||
        next >= 273 ||
        parent[next] !== -1 ||
        Math.abs((next % 21) - x) > 1 ||
        r.grid[next] ||
        (r.s.base && next === 241)
      )
        continue
      parent[next] = k
      q.push(next)
    }
  }
  let path = []
  while (best !== start) {
    path.push({ x: (best % 21) + 0.5, y: Math.floor(best / 21) + 0.5 })
    best = parent[best]
  }
  return path
}
function think(r, t) {
  const s = r.s
  let ai = r.brains.get(t.id)
  if (!ai) {
    ai = { path: [], refresh: 0, side: t.id % 2 ? 1 : -1 }
    r.brains.set(t.id, ai)
  }
  const players = s.players
    .filter((p) => p.h)
    .sort((a, b) => dist(t, a) - dist(t, b))
  const close = players.find((p) => dist(t, p) < 8 && !obstruction(r, t, p))
  const target =
    t.role === 'siege' && (!close || dist(t, close) > 4)
      ? s.base
      : close || players[0]
  if (!target) return
  const d = dist(t, target),
    cover = obstruction(r, t, target)
  const breach =
    cover?.t === 'brick' &&
    ((target === s.base && d < 6) ||
      dist(t, { x: cover.x + 0.5, y: cover.y + 0.5 }) < 1.8)
  const attack = d < 7.8 && (!cover || breach)
  t.c--
  if (t.lock) {
    if (t.c <= 0) {
      fire(s, t)
      t.lock = false
    }
    return
  }
  t.a = angle(t, target)
  if (attack && t.c <= 0) {
    const lead = s.level === 2 ? Math.min(12, Math.floor(d / 0.17)) : 0
    t.a =
      angle(t, {
        x: target.x + (target.vx || 0) * lead,
        y: target.y + (target.vy || 0) * lead,
      }) +
      (Math.random() - 0.5) * [0.29, 0.15, 0.065][s.level]
    t.lock = true
    t.c = [20, 15, 11][s.level]
    return
  }
  const speed = [0.041, 0.053, 0.065][s.level] + Math.min(0.017, s.wave * 0.002)
  let dir = null
  if (s.level > 0 && t.role !== 'siege') {
    const bullet = s.shots.find(
      (b) => !b.bot && dist(t, b) < 3.4 && Math.cos(angle(b, t) - b.a) > 0.98,
    )
    if (bullet && s.time % 30 < 13) dir = bullet.a + (ai.side * Math.PI) / 2
  }
  if (dir === null && attack && d < 5.4) {
    dir = t.a + (d < 2.4 ? Math.PI : (ai.side * Math.PI) / 2)
    if (s.time % 63 === 0) ai.side *= -1
  } else if (dir === null) {
    if (
      ai.refresh-- <= 0 ||
      ai.target !== target ||
      (!ai.path.length && ai.refresh < 8)
    ) {
      ai.path = route(r, t, target)
      ai.refresh = 22
      ai.target = target
    }
    if (ai.path.length && dist(t, ai.path.at(-1)) < 0.09) ai.path.pop()
    dir = ai.path.length ? angle(t, ai.path.at(-1)) : t.a
  }
  if (!move(r, t, dir, speed)) {
    ai.side *= -1
    move(r, t, dir + (ai.side * Math.PI) / 2, speed)
    ai.refresh = 0
  }
}
export function tick(r) {
  const s = r.s
  if (!s?.run || s.pause || s.end || s.pick) return
  if (s.mode === 2) return stepBR(r, TTL)
  s.time++
  s.drops = s.drops.filter((d) => d.until > s.time)
  if (s.delay && --s.delay) return
  if (!s.bots.length && s.left) {
    reinforce(s)
    r.brains.clear()
  }
  s.fx = s.fx.filter((f) => --f.life > 0)
  for (let t of s.players) {
    if (!t.h) continue
    const k = r.clients.get(t.id).input,
      old = { x: t.x, y: t.y }
    t.c--
    if (t.rapid) t.rapid--
    if (t.shield) t.shield--
    if (k.x || k.y) move(r, t, Math.atan2(k.y, k.x), 0.119 + t.speed * 0.013)
    t.vx = t.x - old.x
    t.vy = t.y - old.y
    if (k.a != null) t.a = k.a
    if (t.c <= 0) fire(s, t)
    s.drops = s.drops.filter((d) => {
      if (dist(t, d) > 0.78) return true
      if (d.type === 0) t.h = Math.min(t.max, t.h + 3)
      if (d.type === 1) t.rapid = 240
      if (d.type === 2) t.shield = 150
      return false
    })
  }
  for (let t of s.bots) think(r, t)
  s.shots = s.shots.filter((b) => {
    const v = b.bot ? 0.036 + s.level * 0.004 : 0.092,
      dx = Math.cos(b.a) * v,
      dy = Math.sin(b.a) * v
    for (let j = 0; j < 4; j++) {
      b.x += dx
      b.y += dy
      if (b.x < 0 || b.x >= 21 || b.y < 0 || b.y >= 13) return false
      const w = tile(r, b.x, b.y)
      let big = false
      if (w && w.t !== 'water') {
        if (w.t === 'brick') r.revision++
        if (w.t === 'brick' && !--w.h) {
          s.walls.splice(s.walls.indexOf(w), 1)
          r.grid = null
        }
      } else {
        const hit =
          (b.bot ? s.players : s.bots).find((t) => t.h && dist(t, b) < 0.47) ||
          (b.bot && s.base && dist(s.base, b) < 0.5 ? s.base : null)
        if (!hit) continue
        if (!hit.shield && hit.h && !--hit.h) {
          big = true
          if (hit.bot) {
            s.kills++
            if (
              s.kills % 3 === 0 &&
              s.drops.length < 2 &&
              !s.drops.some((d) => dist(d, hit) < 3.5)
            ) {
              s.drops.push({
                x: hit.x,
                y: hit.y,
                type: (s.kills / 3) % 3,
                until: s.time + 450,
              })
            }
          }
        }
      }
      s.fx.push({ ...b, life: 10, big })
      return false
    }
    return true
  })
  s.bots = s.bots.filter((t) => t.h)
  if (s.base?.h === 0 || !s.players.some((p) => p.h)) s.end = 'lost'
  else if (!s.bots.length && !s.left) {
    if (!s.mode && s.wave === 5) s.end = 'won'
    else if (r.local) s.pick = true
    else {
      s.wave++
      addWave(s)
    }
  }
  if (s.end) {
    s.run = false
    r.expires = Date.now() + TTL
    s.expires = r.expires
  }
}
export function join(r, ws, nick) {
  if (r.s?.mode === 2 && r.s.run) return ws.close(4006, 'Started')
  const id = (
    r.s?.mode === 2 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, 3]
  ).find((i) => !r.clients.has(i))
  if (id == null) return ws.close(4001, 'Full')
  if (r.s?.end) return ws.close(4003, 'Ended')
  r.last = null
  r.clients.set(id, ws)
  ws.input = {}
  ws.nick = name(nick) || 'Lính ' + (id + 1)
  if (!r.s) reset(r, {})
  else
    r.s.players.push({
      ...spawn(id, ws.nick),
      shield: 70,
      kind: 0,
      ready: true,
    })
  ws.send(JSON.stringify({ id }))
  ws.receive = (data) => {
    try {
      let k = JSON.parse(data),
        s = r.s
      if (k.cmd) {
        if (k.cmd === 'name' && !s.end) {
          ws.nick = name(k.name) || ws.nick
          s.players.find((t) => t.id === id).name = ws.nick
          return
        }
        if (s.mode === 2) {
          const p = s.players.find((o) => o.id === id)
          if (
            k.cmd === 'choose' &&
            !s.run &&
            !s.end &&
            Number.isInteger(k.kind) &&
            fleet[k.kind]
          ) {
            ws.kind = p.kind = k.kind
            p.ready = true
          }
          if (k.cmd === 'skill' || k.cmd === 'card') command(s, p, k)
        }
        if (id !== r.clients.keys().next().value) return
        if (k.cmd === 'config' && !s.run && !s.end && r.clients.size === 1)
          reset(r, k)
        if (k.cmd === 'lobby' && s.end && s.mode === 2) reset(r, s)
        if (k.cmd === 'pause' && s.run && !s.pick)
          s.pause = typeof k.value === 'boolean' ? k.value : !s.pause
        if (k.cmd === 'start' && !s.run) {
          if (s.mode === 2 && (s.end || s.players.length < 2)) return
          reset(r, s)
          r.s.run = true
          if (r.s.mode === 2) startBR(r)
          else addWave(r.s)
        }
        if (k.cmd === 'upgrade' && s.pick) {
          const p = s.players[0]
          if (k.i === 0) {
            p.max += 2
            p.h += 2
          } else if (k.i === 1) p.rate = Math.min(5, p.rate + 1)
          else if (k.i === 2) p.speed = Math.min(6, p.speed + 1)
          else {
            p.h = p.max
            if (s.base) s.base.h = 8
          }
          s.pick = false
          s.wave++
          addWave(s)
        }
      } else
        ws.input = {
          x: Math.sign(+k.x) || 0,
          y: Math.sign(+k.y) || 0,
          a: Number.isFinite(k.a) ? k.a : null,
        }
    } catch {}
  }
  ws.leave = () => {
    if (r.clients.get(id) !== ws) return
    r.clients.delete(id)
    r.s.players = r.s.players.filter((p) => p.id !== id)
  }
}
export function frame(r) {
  tick(r)
  r.s.host = r.clients.keys().next().value
  if (r.s.mode === 2 && (r.s.run || r.s.end)) return broadcast(r)
  // Send terrain only on join, destruction, damage or round reset.
  const { walls, ...dynamic } = r.s
  const data = JSON.stringify(dynamic, (_, v) =>
    typeof v === 'number' && !Number.isInteger(v)
      ? Math.round(v * 1000) / 1000
      : v,
  )
  let full
  for (const ws of r.clients.values()) {
    if (ws.bufferedAmount > 65536) continue
    if (ws.revision !== r.revision) {
      full ??= data.slice(0, -1) + ',"walls":' + JSON.stringify(walls) + '}'
      ws.send(full)
      ws.revision = r.revision
    } else if (r.last !== data) ws.send(data)
  }
  r.last = data
}
