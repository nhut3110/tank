import { command, startBR, stepBR, broadcast, fleet } from './royale.mjs'
import {
  biomes,
  biome,
  normalizeSeed,
  randomSeed,
  generateSoloTerrain,
} from './world.mjs'
export const TTL = 600000
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)
const options = (v, max = 2) =>
  Number.isInteger(v) && v >= 0 && v <= max ? v : 0
const hpOption = (v) => (Number.isInteger(v) && v >= 3 && v <= 15 ? v : 5)
const name = (v) =>
  typeof v === 'string'
    ? v
        .replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '')
        .trim()
        .slice(0, 16)
    : ''
export function terrain(map, mode, seed = '') {
  if (seed || map > 2) return generateSoloTerrain(map, mode, seed || 'CLASSIC')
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
export function spawn(id, nick, hp = 5) {
  const spots = [
    [7.5, 10.5],
    [13.5, 10.5],
    [6.5, 10.5],
    [14.5, 10.5],
    [4.5, 8.5],
    [16.5, 8.5],
    [4.5, 4.5],
    [16.5, 4.5],
    [8.5, 4.5],
    [12.5, 4.5],
  ]
  const [x, y] = spots[id % spots.length]
  return {
    id,
    name: nick || 'Lính ' + (id + 1),
    x,
    y,
    h: hp,
    max: hp,
    c: 0,
    a: -Math.PI / 2,
    b: -Math.PI / 2,
    rapid: 0,
    rate: 0,
    speed: 0,
    shield: 0,
    flash: 0,
  }
}
function reset(r, k, starting = false) {
  let randomMap = k.map === biomes.length || !!k.randomMap
  let map = randomMap
    ? Math.floor(Math.random() * biomes.length)
    : options(k.map, biomes.length - 1)
  let mode = options(k.mode, r.local ? 1 : 2),
    level = options(k.level),
    hp = hpOption(k.hp),
    seed = normalizeSeed(k.seed) || (randomMap ? randomSeed() : '')
  let players = Array.from(r.clients, ([i, w]) => ({
    ...spawn(i, w.nick, hp),
    kind: w.kind ?? 0,
    ready: true,
  }))
  r.s = {
    map,
    mode,
    level,
    hp,
    seed,
    players,
    walls: terrain(map, mode, seed),
    base: mode ? null : { x: 10.5, y: 11.5, h: 8 },
    bots: [],
    shots: [],
    fx: [],
    drops: [],
    plane: null,
    flare: 0,
    flarePos: null,
    wave: 1,
    kills: 0,
    run: false,
    warmup: !r.local && !starting,
    pause: false,
    end: '',
    time: 0,
    left: 0,
  }
  for (const client of r.clients.values()) client.input = {}
  r.brains = new Map()
  r.grid = null
  r.last = null
  r.expires = 0
  r.revision = (r.revision || 0) + 1
  if (r.s.warmup) preparePractice(r)
}
function addWave(s) {
  s.shots = []
  s.fx = []
  s.delay = 60
  s.left = 3 + s.wave + 2 * (s.players.length - 1) + s.level
  for (let p of s.players) {
    Object.assign(p, {
      x: spawn(p.id, p.name, s.hp).x,
      y: 10.5,
      h: Math.min(p.max, Math.max(2, p.h) + 1),
      shield: 75,
      ping: 0,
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
      flash: 0,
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
  t.flash = 16
  s.shots.push({ x: t.x, y: t.y, a: t.a, bot: !!t.bot, owner: t.id })
}
// Straight shots pass over rivers, never through cover.
function obstruction(r, u, v) {
  const n = Math.ceil(dist(u, v) * 12)
  for (let i = 1; i < n; i++) {
    const w = tile(r, u.x + ((v.x - u.x) * i) / n, u.y + ((v.y - u.y) * i) / n)
    if (w && w.t !== 'water') return w
  }
}
// Rank reachable firing positions by travel distance, sightline and spacing.
// Keep the path search on a slower cadence than steering.
function route(r, t, target, ai) {
  const s = r.s
  const start = Math.floor(t.y) * 21 + Math.floor(t.x)
  const { parent, queue, depth, busy } = ai
  parent.fill(-1)
  busy.fill(0)
  for (const other of s.bots) {
    if (other === t || !other.h) continue
    busy[Math.floor(other.y) * 21 + Math.floor(other.x)] = 1
    const next = r.brains.get(other.id)?.path.at(-1)
    if (next) busy[Math.floor(next.y) * 21 + Math.floor(next.x)] = 1
  }
  queue[0] = parent[start] = start
  depth[start] = 0
  let count = 1,
    best = start,
    cost = Infinity,
    limit = 273
  if (!r.grid) tile(r, t.x, t.y)
  for (let j = 0; j < count; j++) {
    const k = queue[j],
      x = k % 21,
      y = Math.floor(k / 21),
      steps = depth[k]
    if (steps > limit) break
    const p = { x: x + 0.5, y: y + 0.5 }
    const distance = dist(p, target)
    const flank =
      t.role === 'flank' ? Math.max(0, 3 - (p.x - target.x) * ai.wing) * 0.7 : 0
    const targetRange = t.role === 'hunt' ? 3.8 : 5.3
    const cover = distance < 7.5 && obstruction(r, p, target)
    const clear =
      distance < 7.5 &&
      distance > 1.5 &&
      !cover &&
      !(ai.shift && dist(p, ai.anchor) < 1.6) &&
      !obstruction(r, p, { x: target.x + 0.23, y: target.y }) &&
      !obstruction(r, p, { x: target.x - 0.23, y: target.y })
    const breach =
      cover?.t === 'brick' &&
      distance < 7.5 &&
      dist(p, { x: cover.x + 0.5, y: cover.y + 0.5 }) < 2
    const penalty = clear
      ? 0
      : breach && !(ai.shift && dist(p, ai.anchor) < 1.6)
        ? 9
        : 40 + distance
    const score =
      steps * 0.68 +
      Math.abs(distance - targetRange) * 0.85 +
      flank +
      penalty +
      busy[k] * 8
    if (score < cost) {
      best = k
      cost = score
    }
    if (clear) limit = Math.min(limit, steps + 4)
    for (const next of [k + 21, k + ai.wing, k - ai.wing, k - 21]) {
      if (
        next < 0 ||
        next >= 273 ||
        parent[next] !== -1 ||
        Math.abs((next % 21) - x) > 1 ||
        r.grid[next] ||
        (s.base && next === 241) ||
        (busy[next] && steps === 0 && ai.stuck < 3)
      )
        continue
      parent[next] = k
      depth[next] = steps + 1
      queue[count++] = next
    }
  }
  const path = []
  if (best === start)
    path.push({ x: (start % 21) + 0.5, y: Math.floor(start / 21) + 0.5 })
  while (best !== start) {
    path.push({ x: (best % 21) + 0.5, y: Math.floor(best / 21) + 0.5 })
    best = parent[best]
  }
  return path
}

// Only react to a round that is approaching and will cross the hull.
function evasiveAngle(r, t, ai) {
  const s = r.s
  if (!s.level || t.role === 'siege') return null
  if (ai.dodgeUntil > s.time) return ai.dodge
  if (ai.reactAt > s.time) return null
  let threat,
    closest = s.level === 2 ? 4.6 : 3.7,
    side = 1
  for (const b of s.shots) {
    if (b.bot) continue
    const dx = t.x - b.x,
      dy = t.y - b.y,
      cos = Math.cos(b.a),
      sin = Math.sin(b.a)
    const along = dx * cos + dy * sin,
      cross = dy * cos - dx * sin
    if (
      along < 0.3 ||
      along > closest ||
      Math.abs(cross) > 0.55 ||
      obstruction(r, b, t)
    )
      continue
    threat = b
    closest = along
    side = Math.abs(cross) < 0.05 ? ai.side : Math.sign(cross)
  }
  if (!threat) return null
  ai.reactAt = s.time + (s.level === 2 ? 24 : 44)
  for (const sign of [side, -side]) {
    const a = threat.a + (sign * Math.PI) / 2
    if (!free(r, t, t.x + Math.cos(a) * 0.54, t.y + Math.sin(a) * 0.54))
      continue
    ai.dodge = a
    ai.dodgeUntil = s.time + (s.level === 2 ? 11 : 8)
    ai.refresh = 0
    return a
  }
  return null
}

function think(r, t) {
  const s = r.s,
    env = biome(s.map)
  if (t.flash > 0) t.flash--
  let ai = r.brains.get(t.id)
  if (!ai) {
    const wing = t.x < 10.5 ? -1 : 1
    ai = {
      path: [],
      refresh: 0,
      side: wing,
      wing,
      stuck: 0,
      depth: new Uint16Array(273),
      queue: new Int16Array(273),
      parent: new Int16Array(273),
      busy: new Uint8Array(273),
    }
    r.brains.set(t.id, ai)
  }
  // A tank firing at a bad angle or trapped in a corner must relocate.
  if (!ai.anchor || dist(t, ai.anchor) > 1.4 || s.time - ai.anchor.time > 200) {
    ai.anchor = { x: t.x, y: t.y, time: s.time }
    ai.shift = false
  } else if (s.time - ai.anchor.time > 120 && !ai.shift) {
    ai.shift = true
    ai.refresh = 0
    ai.side *= -1
    ai.wing *= -1
  }
  t.c--
  if (t.lock) {
    if (t.c <= 0) {
      fire(s, t)
      t.lock = false
    }
    return
  }
  let nearest,
    close,
    range = Infinity,
    closeRange = 8
  for (const p of s.players) {
    if (!p.h) continue
    const d = dist(t, p)
    if (d < range) {
      nearest = p
      range = d
    }
    if (d < closeRange && !obstruction(r, t, p)) {
      close = p
      closeRange = d
    }
  }
  if (!nearest) return
  const siege = t.role === 'siege' && s.base && closeRange > 4.5
  const target = siege ? s.base : close || nearest
  const d = dist(t, target)
  const cover = obstruction(r, t, target)
  const breach =
    cover?.t === 'brick' &&
    ((siege && d < 6) || dist(t, { x: cover.x + 0.5, y: cover.y + 0.5 }) < 2)
  const attack = !ai.shift && d < 7.5 && (!cover || breach)
  const dodge = evasiveAngle(r, t, ai)
  t.a = angle(t, target)
  if (dodge === null && attack && t.c <= 0) {
    const windup = [20, 15, 11][s.level]
    // Lead moving targets, but never lead into a solid wall.
    const flight = d / ((0.144 + 0.016 * s.level) * env.bulletMul)
    const lead = Math.min(23, (windup + flight) * [0, 0.32, 0.69][s.level])
    const aim = {
      x: target.x + (target.vx || 0) * lead,
      y: target.y + (target.vy || 0) * lead,
    }
    if (
      !cover &&
      aim.x >= 0 &&
      aim.x < 21 &&
      aim.y >= 0 &&
      aim.y < 13 &&
      !obstruction(r, t, aim)
    )
      t.a = angle(t, aim)
    if (ai.shotX !== target.x || ai.shotY !== target.y) ai.stationaryShots = 0
    ai.shotX = target.x
    ai.shotY = target.y
    const precision = 1 + Math.min(4, ai.stationaryShots++ * 0.55)
    t.a += ((Math.random() - 0.5) * [0.26, 0.15, 0.065][s.level]) / precision
    t.lock = true
    t.c = windup
    return
  }
  const speed =
    ([0.041, 0.053, 0.065][s.level] + Math.min(0.017, s.wave * 0.002)) *
    env.speedMul
  let dir = dodge
  if (dir === null && attack && !breach && d < 5.3) {
    if (s.time % 63 === t.id) ai.side *= -1
    dir = t.a + (d < 2.3 ? Math.PI : (ai.side * Math.PI) / 2)
    ai.refresh = 0
  } else if (dir === null) {
    if (
      ai.refresh-- <= 0 ||
      ai.target !== target ||
      (ai.revision !== r.revision && ai.refresh < 10)
    ) {
      ai.path = route(r, t, target, ai)
      ai.refresh = 17 + (t.id % 7)
      ai.target = target
      ai.revision = r.revision
    }
    while (ai.path.length && dist(t, ai.path.at(-1)) < 0.085) ai.path.pop()
    if (ai.path.length) dir = angle(t, ai.path.at(-1))
    else if (!attack) {
      ai.refresh = 0
      const center = { x: Math.floor(t.x) + 0.5, y: Math.floor(t.y) + 0.5 }
      if (dist(t, center) < 0.03) return
      dir = angle(t, center)
    } else dir = t.a
    if (!ai.path.length && breach && !ai.shift) return
  }
  if (move(r, t, dir, speed)) {
    ai.stuck = 0
    return
  }
  ai.stuck++
  ai.dodgeUntil = 0
  // Re-center in narrow passages before turning the corner.
  const center = { x: Math.floor(t.x) + 0.5, y: Math.floor(t.y) + 0.5 }
  if (dist(t, center) > 0.08 && move(r, t, angle(t, center), speed)) return
  if (!move(r, t, dir + (ai.side * Math.PI) / 2, speed)) ai.side *= -1
  ai.refresh = Math.min(ai.refresh, 3)
}
// Practice uses the normal movement/weapon stats, without damage or match carryover.
function preparePractice(r) {
  const s = r.s
  s.targets = []
  for (const [tx, ty] of [
    [7, 6],
    [13, 6],
    [10, 2],
  ]) {
    let best,
      score = Infinity
    for (let y = 1; y < 10; y++)
      for (let x = 1; x < 20; x++) {
        const spot = { x: x + 0.5, y: y + 0.5, hit: 0 }
        const cost = Math.hypot(x - tx, y - ty)
        if (
          cost >= score ||
          tile(r, x, y) ||
          s.targets.some((o) => dist(spot, o) < 2) ||
          s.players.some((o) => dist(spot, o) < 1)
        )
          continue
        best = spot
        score = cost
      }
    if (best) s.targets.push(best)
  }
  for (const p of s.players) preparePilot(r, p)
}
function preparePilot(r, p) {
  const s = r.s
  if (!free(r, p, p.x, p.y) || s.targets?.some((o) => dist(o, p) < 1)) {
    let best,
      score = Infinity
    for (let y = 0; y < 13; y++)
      for (let x = 0; x < 21; x++) {
        const pos = { x: x + 0.5, y: y + 0.5 }
        const cost = dist(p, pos)
        if (
          cost >= score ||
          !free(r, p, pos.x, pos.y) ||
          s.targets?.some((o) => dist(o, pos) < 1)
        )
          continue
        best = pos
        score = cost
      }
    if (best) Object.assign(p, best)
  }
  if (s.mode === 2) {
    p.h = p.max = Math.round((fleet[p.kind].h * s.hp) / 5)
  }
  p.practice = 0
  p.shield = p.cd = p.flash = 0
}
function stepWarmup(r) {
  const s = r.s
  s.time++
  s.fx = s.fx.filter((f) => --f.life > 0)
  const env = biome(s.map)
  for (const target of s.targets) if (target.hit) target.hit--
  for (const t of s.players) {
    const k = r.clients.get(t.id)?.input
    if (!k) continue
    const u = s.mode === 2 ? fleet[t.kind] : null
    for (const key of [
      'c',
      'cd',
      'boost',
      'shield',
      'haste',
      'veil',
      'armor',
      'scan',
      'flash',
    ])
      if (t[key] > 0) t[key]--
    if (k.x || k.y)
      move(
        r,
        t,
        Math.atan2(k.y, k.x),
        (u ? u.speed / 30 : 0.119) * env.speedMul * (t.boost ? 1.55 : 1),
      )
    if (k.a != null) t.a = k.a
    if (k.fire && t.c <= 0) {
      t.c = u ? Math.round(u.reload * (t.haste ? 0.71 : 1)) : 10
      t.flash = 16
      s.shots.push({
        x: t.x,
        y: t.y,
        a: t.a,
        bot: false,
        owner: t.id,
        speed:
          (u && t.kind === 2 ? 0.44 : 0.37) *
          env.bulletMul *
          (t.scan ? 1.25 : 1),
      })
    }
    t.hidden = !!t.veil
  }
  s.shots = s.shots.filter((b) => {
    const dx = (Math.cos(b.a) * b.speed) / 4,
      dy = (Math.sin(b.a) * b.speed) / 4
    for (let j = 0; j < 4; j++) {
      b.x += dx
      b.y += dy
      if (b.x < 0 || b.x >= 21 || b.y < 0 || b.y >= 13) return false
      const w = tile(r, b.x, b.y)
      const target = s.targets.find((t) => dist(t, b) < 0.48)
      if (
        target ||
        (w && w.t !== 'water') ||
        s.players.some((t) => t.id !== b.owner && dist(t, b) < 0.47)
      ) {
        if (target) {
          const owner = s.players.find((t) => t.id === b.owner)
          if (owner) owner.practice++
          target.hit = 8
        }
        s.fx.push({ x: b.x, y: b.y, life: 10, big: false })
        return false
      }
    }
    return true
  })
}
export function tick(r) {
  const s = r.s
  if (!s || s.pause || s.end || s.pick) return
  if (!s.run) {
    if (s.warmup && r.clients.size) stepWarmup(r)
    return
  }
  if (s.mode === 2) return stepBR(r, TTL)
  const env = biome(s.map)
  s.time++
  if (s.flare > 0) s.flare--
  if (s.plane && !--s.plane.eta) {
    s.drops.push({ x: s.plane.x, y: s.plane.y, type: 4, until: 0 })
    s.plane = null
  }
  s.drops = s.drops.filter((d) => !d.until || d.until > s.time)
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
    if (t.ping > 0) t.ping--
    if (t.rapid) t.rapid--
    if (t.shield) t.shield--
    if (t.flash) t.flash--
    if (k.x || k.y)
      move(r, t, Math.atan2(k.y, k.x), (0.119 + t.speed * 0.013) * env.speedMul)
    t.vx = t.x - old.x
    t.vy = t.y - old.y
    if (k.a != null) t.a = k.a
    if (!t.away && t.c <= 0) fire(s, t)
    s.drops = s.drops.filter((d) => {
      if (dist(t, d) > 0.78) return true
      if (d.type === 0) t.h = Math.min(t.max, t.h + 3)
      if (d.type === 1) t.rapid = 240
      if (d.type === 2) t.shield = 150
      if (d.type === 3) {
        // Rare Night Super Flare: red illumination + airdrop right at this spot!
        s.flare = 180
        s.flarePos = { x: d.x, y: d.y }
        s.plane = { x: d.x, y: d.y, eta: 150 }
      }
      if (d.type === 4) {
        t.h = t.max
        t.shield = 180
        t.rapid = 240
      }
      return false
    })
  }
  for (let t of s.bots) think(r, t)
  s.shots = s.shots.filter((b) => {
    const v = (b.bot ? 0.036 + s.level * 0.004 : 0.092) * env.bulletMul,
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
        const dmg = !b.bot && env.dmgMul > 1.05 && Math.random() < 0.25 ? 2 : 1
        if (!hit.shield && hit.h) {
          hit.h = Math.max(0, hit.h - dmg)
          if (!hit.h) {
            big = true
            if (hit.bot) {
              s.kills++
              if (
                s.kills % 3 === 0 &&
                s.drops.length < 2 &&
                !s.drops.some((d) => dist(d, hit) < 3.5)
              ) {
                const spawnFlare =
                  env.night &&
                  !s.drops.some((d) => d.type === 3) &&
                  Math.random() < 0.16
                s.drops.push({
                  x: hit.x,
                  y: hit.y,
                  type: spawnFlare ? 3 : (s.kills / 3) % 3,
                  until: s.time + 450,
                })
              }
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
// Preserve membership order while delegating controls to a connected host.
function activeIds(r) {
  return [...r.clients.keys()].filter((id) => !r.clients.get(id).until)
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
  else {
    const p = {
      ...spawn(id, ws.nick, r.s.hp),
      shield: 70,
      kind: 0,
      ready: true,
    }
    if (r.s.warmup) preparePilot(r, p)
    r.s.players.push(p)
  }
  ws.id = id
  ws.send(JSON.stringify({ id, ticket: ws.ticket }))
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
        if (
          k.cmd === 'ping' &&
          !r.local &&
          s.mode !== 2 &&
          s.run &&
          !s.pause &&
          !s.delay
        ) {
          const me = s.players.find((p) => p.id === id)
          if (me?.h && !me.ping) me.ping = 120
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
            if (p.kind !== k.kind) {
              ws.kind = p.kind = k.kind
              const score = p.practice
              preparePilot(r, p)
              p.practice = score
              p.c = p.boost = p.haste = p.veil = p.scan = p.armor = 0
            }
            p.ready = true
          }
          if (k.cmd === 'skill' || k.cmd === 'card') command(s, p, k)
        }
        const online = activeIds(r)
        if (id !== online[0]) return
        if (k.cmd === 'config' && !s.run && !s.end && r.clients.size === 1)
          reset(r, k)
        if (k.cmd === 'lobby' && s.end && s.mode === 2) reset(r, s)
        if (k.cmd === 'pause' && s.run && !s.pick)
          s.pause = typeof k.value === 'boolean' ? k.value : !s.pause
        if (k.cmd === 'start' && !s.run) {
          if (s.mode === 2 && (s.end || online.length < 2)) return
          reset(r, s, true)
          r.s.run = true
          r.s.warmup = false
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
          fire: !!k.fire,
        }
    } catch {}
  }
  ws.leave = () => {
    if (r.clients.get(id) !== ws) return
    r.clients.delete(id)
    r.s.players = r.s.players.filter((p) => p.id !== id)
    if (r.s.warmup) r.s.shots = r.s.shots.filter((b) => b.owner !== id)
  }
}
export function frame(r) {
  for (const p of r.s.players)
    p.away = r.clients.get(p.id)?.until ? true : undefined
  tick(r)
  r.s.host = activeIds(r)[0]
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
