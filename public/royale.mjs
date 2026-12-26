import {
  BR_W,
  BR_H,
  BR_CENTER,
  biome,
  generateBRLandscape,
  makeRng,
} from './world.mjs'

// HP (baseline at hpSetting=5), tiles/s, damage, reload ticks, active cooldown seconds.
export const fleet = [
  ['Báo đêm', 112, 4.9, 14, 12, 12, 'Bứt tốc', 'Tăng 55% tốc độ trong 3 giây.'],
  ['Pháo đài', 138, 3.1, 14, 16, 19, 'Khiên thép', 'Chặn đạn trong 1,5 giây.'],
  [
    'Diều hâu',
    108,
    3.8,
    26,
    24,
    15,
    'Xuyên phá',
    'Đạn tốc độ cao, thêm 12 sát thương.',
  ],
  [
    'Cuồng phong',
    108,
    4.1,
    9,
    8,
    17,
    'Quá tải',
    'Bắn nhanh hơn 33% trong 3 giây.',
  ],
  ['Cứu hộ', 124, 3.7, 14, 14, 19, 'Tái tạo', 'Hồi ngay 24 giáp.'],
  [
    'Bọ cạp',
    126,
    4.2,
    15,
    14,
    16,
    'Xung điện',
    'Trong 7 ô, làm chậm xe 3 giây và nạp đạn chậm 1,5 giây.',
  ],
  [
    'Lôi thần',
    126,
    3.6,
    19,
    17,
    17,
    'Tản đạn',
    'Bắn thêm 5 viên hình quạt, 9 sát thương mỗi viên.',
  ],
  [
    'Bóng ma',
    118,
    4.5,
    13,
    11,
    17,
    'Tàng hình',
    'Ẩn khỏi đối thủ ngoài 3 ô trong 2 giây.',
  ],
  [
    'Ra đa',
    127,
    4,
    14,
    13,
    14,
    'Trinh sát',
    'Phát hiện địch ẩn và tăng 25% tốc độ đạn trong 5 giây.',
  ],
  [
    'Thiết giáp',
    126,
    3.4,
    17,
    16,
    16,
    'Giải trừ',
    'Xóa hiệu ứng xấu, giảm 25% sát thương trong 4 giây.',
  ],
].map(([name, h, speed, dmg, reload, cd, skill, desc]) => ({
  name,
  h,
  speed,
  dmg,
  reload,
  cd,
  skill,
  desc,
}))

export const colors = [
  '#ffcd32',
  '#71bfff',
  '#ff8378',
  '#30ebce',
  '#97ed67',
  '#e28aff',
  '#ff9447',
  '#bbbaff',
  '#40dfff',
  '#fd81bb',
]

export const cards = [
  'Nạp nhanh + chậm xe',
  'Tăng tốc + giáp vỡ',
  'Hồi 30 + lộ vị trí',
]

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const center = BR_CENTER
export const ARENA_W = BR_W
export const ARENA_H = BR_H

export function landscape(map, seed = '') {
  return generateBRLandscape(map, seed)
}

const key = (x, y) => Math.floor(x) + BR_W * Math.floor(y)

// Rank open cells by room to maneuver and nearby hard cover. Shun
// unobstructed shots between drop points, especially in a full room.
function landingCost(grid, x, y, players) {
  let exits = 0,
    cover = 0
  for (const d of [1, -1, BR_W, -BR_W]) {
    const k = key(x, y)
    if (!grid.has(k + d)) exits++
    for (let i = 1; i <= 3; i++) {
      const w = grid.get(k + d * i)
      if (w && w.t !== 'water') {
        cover++
        break
      }
    }
  }
  let penalty = exits < 3 ? 9 : exits === 3 ? 0.9 : 0
  if (!cover) penalty += 2.5
  for (const p of players) {
    const len = Math.hypot(p.x - x, p.y - y)
    if (len > 16) continue
    let clear = true
    for (let t = 0.25; t < len; t += 0.25) {
      const w = grid.get(
        key(x + ((p.x - x) * t) / len, y + ((p.y - y) * t) / len),
      )
      if (w && w.t !== 'water') {
        clear = false
        break
      }
    }
    if (clear) penalty += 6
  }
  return penalty
}

export function startBR(r) {
  const s = r.s
  const seed = s.seed || 'ROYALE'
  const rng = makeRng(seed + ':ZONE:' + s.map)
  // 70% converge near center, 30% pull toward an off-center quadrant.
  let targetX = BR_CENTER.x + (rng() - 0.5) * 4,
    targetY = BR_CENTER.y + (rng() - 0.5) * 3
  if (rng() < 0.3) {
    targetX = 12 + rng() * (BR_W - 24)
    targetY = 8 + rng() * (BR_H - 16)
  }
  Object.assign(s, landscape(s.map, seed), {
    delay: 135, // 1.5s parachute drop + 3s (3-2-1-FIGHT) countdown
    dropPhase: 45,
    radius: 34,
    zoneX: BR_CENTER.x,
    zoneY: BR_CENTER.y,
    targetX: Math.round(targetX * 10) / 10,
    targetY: Math.round(targetY * 10) / 10,
    alive: s.players.length,
    placements: [],
    plane: null,
    flare: 0,
    flarePos: null,
  })
  r.grid = new Map(s.walls.map((w) => [key(w.x, w.y), w]))
  // End the last contraction on reachable ground rather than inside a bunker.
  let nearest = Infinity
  for (let y = 2; y < BR_H - 2; y++)
    for (let x = 2; x < BR_W - 2; x++) {
      const k = key(x, y)
      if (
        r.grid.has(k) ||
        [1, -1, BR_W, -BR_W].filter((d) => !r.grid.has(k + d)).length < 3
      )
        continue
      const d = (x + 0.5 - targetX) ** 2 + (y + 0.5 - targetY) ** 2
      if (d < nearest) {
        s.targetX = x + 0.5
        s.targetY = y + 0.5
        nearest = d
      }
    }
  r.wallEdits = []
  const hpScale = (s.hp || 5) / 5
  const offset = Math.random() * Math.PI * 2
  s.players.forEach((p, i) => {
    const a = offset + (i * 2 * Math.PI) / s.players.length,
      unit = fleet[p.kind]
    const tx = BR_CENTER.x + 20 * Math.cos(a),
      ty = BR_CENTER.y + 13 * Math.sin(a)
    const landed = s.players.slice(0, i)
    let x = BR_CENTER.x,
      y = BR_CENTER.y,
      best = Infinity
    for (let row = 1; row < BR_H - 1; row++)
      for (let col = 1; col < BR_W - 1; col++) {
        const v = { x: col + 0.5, y: row + 0.5 }
        let cost = Math.hypot(v.x - tx, v.y - ty)
        if (
          cost >= best ||
          r.grid.has(key(v.x, v.y)) ||
          s.bushes.some((b) => dist(b, v) < 1.55) ||
          landed.some((o) => dist(o, v) < 5)
        )
          continue
        cost += landingCost(r.grid, v.x, v.y, landed)
        if (cost >= best) continue
        x = v.x
        y = v.y
        best = cost
      }
    const maxHp = Math.max(30, Math.round(unit.h * hpScale))
    Object.assign(p, {
      x,
      y,
      a: a + Math.PI,
      b: a + Math.PI,
      h: maxHp,
      max: maxHp,
      kills: 0,
      cd: 0,
      boost: 0,
      slow: 0,
      haste: 0,
      jam: 0,
      veil: 0,
      scan: 0,
      armor: 0,
      overcharge: 0,
      vamp: 0,
      blind: 0,
      fragile: 0,
      marked: 0,
      card: 0,
      flash: 0,
      shield: 0,
      c: 0,
    })
  })
  // Spawn 1-3 initial temporary drops (never exceeding 3).
  const initial = Math.min(3, Math.max(1, Math.ceil(s.alive / 3)))
  for (let i = 0; i < initial; i++) supply(r, i % 2 ? 2 : 0)
}

function shoot(s, p, dmg, speed, offset = 0) {
  const env = biome(s.map)
  const finalDmg = Math.round(dmg * env.dmgMul * (p.overcharge ? 1.3 : 1))
  p.flash = 20
  s.shots.push({
    x: p.x,
    y: p.y,
    a: p.a + offset,
    owner: p.id,
    dmg: finalDmg,
    speed: speed * env.bulletMul,
    age: 0,
  })
}

export function command(s, p, k) {
  if ((!s.run && !s.warmup) || s.pause || s.delay || !p.h) return
  if (k.cmd === 'card' && p.card && [0, 1, 2].includes(k.i)) {
    p.card = 0
    if (k.i === 0) {
      p.haste = 210
      p.slow = 120
    }
    if (k.i === 1) {
      p.boost = 210
      p.fragile = 150
    }
    if (k.i === 2) {
      p.h = Math.min(p.max, p.h + Math.round(30 * ((s.hp || 5) / 5)))
      p.marked = 150
    }
  }
  if (k.cmd !== 'skill' || p.cd) return
  const u = fleet[p.kind],
    env = biome(s.map)
  p.cd = s.warmup ? 120 : Math.round(u.cd * 30 * env.cdMul)
  switch (p.kind) {
    case 0:
      p.boost = 90
      break
    case 1:
      p.shield = 45
      break
    case 2:
      shoot(s, p, 38, 0.72)
      break
    case 3:
      p.haste = 90
      break
    case 4:
      p.h = Math.min(p.max, p.h + Math.round(24 * ((s.hp || 5) / 5)))
      break
    case 5:
      if (s.warmup) {
        for (const target of s.targets)
          if (dist(target, p) <= 7) target.hit = 20
        break
      }
      for (const o of s.players)
        if (o !== p && o.h && dist(p, o) <= 7) {
          o.slow = 90
          o.jam = 45
        }
      break
    case 6:
      for (let i = -2; i <= 2; i++) shoot(s, p, 9, 0.36, i * 0.15)
      break
    case 7:
      p.veil = 60
      break
    case 8:
      p.scan = 150
      break
    case 9:
      p.slow = p.jam = p.marked = p.blind = p.fragile = 0
      p.armor = 120
      break
  }
}

// Five slower 45-second phases (15s calm + 30s contraction) for longer tactical matches.
export function circle(t) {
  const radii = [34, 22, 14, 8, 3.5, 0],
    i = Math.min(4, Math.floor(t / 1350)),
    f = Math.min(1, Math.max(0, (t - i * 1350 - 450) / 900))
  return radii[i] + (radii[i + 1] - radii[i]) * f
}

function loot(s, p, d) {
  if (d.type === 3) {
    // Rare Night Super Flare: illuminates entire map in red for 6s and calls an airdrop at this spot!
    s.flare = 180
    s.flarePos = { x: d.x, y: d.y }
    s.plane = { x: d.x, y: d.y, eta: 150 }
    return
  }
  if (d.type === 2) {
    p.card = 240
    return
  }
  if (d.type === 1) {
    // Permanent airdrop crate: rich reward (heal + shield + overcharge).
    p.shield = 90
    p.overcharge = 180
    p.h = Math.min(p.max, p.h + Math.round(28 * ((s.hp || 5) / 5)))
    return
  }
  // Balanced random buff/debuff chest (6 buffs, 4 short debuffs).
  switch (Math.floor(Math.random() * 10)) {
    case 0:
      p.slow = 85
      break
    case 1:
      p.jam = 80
      break
    case 2:
      p.blind = 90
      break
    case 3:
      p.fragile = 110
      break
    case 4:
      p.boost = 150
      break
    case 5:
      p.haste = 150
      break
    case 6:
      p.shield = 70
      break
    case 7:
      p.armor = 150
      break
    case 8:
      p.overcharge = 150
      break
    case 9:
      p.vamp = 180
      break
  }
}

// Temporary drops: strictly 1-3 on field, vanish after 15s (450 ticks).
// Airdrop crates (type 1): permanent until collected (until = 0).
export function dropCap(s) {
  return Math.min(3, Math.max(1, Math.ceil(s.radius / 10)))
}

function supply(r, type) {
  const s = r.s
  if (s.radius < 4) return
  const tempCount = s.drops.filter((d) => d.type !== 1).length
  if (type === 1 && s.plane) return
  if (type !== 1 && tempCount >= dropCap(s)) return
  const zx = s.zoneX ?? BR_CENTER.x,
    zy = s.zoneY ?? BR_CENTER.y
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2
    const d = Math.sqrt(Math.random()) * Math.min(24, s.radius * 0.75)
    const pos = {
      x: Math.floor(zx + Math.cos(a) * d) + 0.5,
      y: Math.floor(zy + Math.sin(a) * d) + 0.5,
    }
    if (
      pos.x < 1 ||
      pos.x > BR_W - 1 ||
      pos.y < 1 ||
      pos.y > BR_H - 1 ||
      r.grid.has(key(pos.x, pos.y)) ||
      s.players.some((p) => p.h && dist(p, pos) < 2.5) ||
      s.bushes.some((b) => dist(b, pos) < 1.95) ||
      s.drops.some((o) => dist(o, pos) < 6) ||
      (s.plane && dist(s.plane, pos) < 6)
    )
      continue
    if (type === 1) s.plane = { ...pos, eta: 150 }
    else s.drops.push({ ...pos, type, until: s.time + 450 })
    return
  }
}

export function stepBR(r, ttl) {
  const s = r.s
  if (s.delay) {
    s.delay--
    return
  }
  s.time++
  s.radius = circle(s.time)
  const shrinkFrac = Math.min(1, Math.max(0, (34 - s.radius) / 34))
  s.zoneX =
    BR_CENTER.x + ((s.targetX ?? BR_CENTER.x) - BR_CENTER.x) * shrinkFrac
  s.zoneY =
    BR_CENTER.y + ((s.targetY ?? BR_CENTER.y) - BR_CENTER.y) * shrinkFrac
  const zc = { x: s.zoneX, y: s.zoneY }

  // Temporary drops expire after 15s or outside zone; plane airdrops (type 1, until=0) stay until collected!
  s.drops = s.drops.filter(
    (d) => d.type === 1 || (d.until > s.time && dist(d, zc) < s.radius + 0.5),
  )
  const tempDrops = s.drops.filter((d) => d.type !== 1)
  const cap = dropCap(s)
  if (tempDrops.length > cap) {
    let remove = tempDrops.length - cap
    s.drops = s.drops.filter((d) => {
      if (d.type !== 1 && remove > 0) {
        remove--
        return false
      }
      return true
    })
  }
  if (s.time % 1350 === 180) supply(r, 1)
  if (s.time % 330 === 0) {
    const nightFlare =
      biome(s.map).night &&
      !s.drops.some((d) => d.type === 3) &&
      Math.random() < 0.14
    supply(r, nightFlare ? 3 : s.time % 660 ? 0 : 2)
  }
  if (s.flare > 0) s.flare--
  if (s.plane && !--s.plane.eta) {
    s.drops.push({ x: s.plane.x, y: s.plane.y, type: 1, until: 0 })
    s.plane = null
  }
  s.fx = s.fx.filter((f) => --f.life > 0)
  const env = biome(s.map)
  for (const p of s.players) {
    if (!p.h) continue
    for (const k of [
      'cd',
      'shield',
      'slow',
      'boost',
      'jam',
      'haste',
      'armor',
      'overcharge',
      'vamp',
      'blind',
      'fragile',
      'veil',
      'scan',
      'marked',
      'card',
      'flash',
    ])
      if (p[k] > 0) p[k]--
    const k = r.clients.get(p.id)?.input || {},
      u = fleet[p.kind]
    if (k.a != null) p.a = k.a
    if (k.x || k.y) {
      const free = (x, y) =>
        x > 0.4 &&
        x < BR_W - 0.4 &&
        y > 0.4 &&
        y < BR_H - 0.4 &&
        [-0.37, 0.37].every((dx) =>
          [-0.37, 0.37].every((dy) => !r.grid.has(key(x + dx, y + dy))),
        ) &&
        !s.players.some((o) => o !== p && o.h && dist(o, { x, y }) < 0.8)
      p.b = Math.atan2(k.y, k.x)
      const v =
        (u.speed / 30) *
        env.speedMul *
        (p.boost ? 1.55 : 1) *
        (p.slow ? 0.65 : 1)
      const x = p.x + Math.cos(p.b) * v,
        y = p.y + Math.sin(p.b) * v
      // Guide a single-axis turn into narrow lanes. Check both the slide
      // and the intended entry so this never cuts across a blocked corner.
      const towardLane = (t) =>
        t + Math.max(-v, Math.min(v, Math.floor(t) + 0.5 - t))
      if (!k.y && !free(x, p.y) && free(x, Math.floor(p.y) + 0.5)) {
        const ay = towardLane(p.y)
        if (free(p.x, ay)) p.y = ay
      } else if (!k.x && !free(p.x, y) && free(Math.floor(p.x) + 0.5, y)) {
        const ax = towardLane(p.x)
        if (free(ax, p.y)) p.x = ax
      } else {
        if (free(x, p.y)) p.x = x
        if (free(p.x, y)) p.y = y
      }
    }
    p.hidden =
      !p.marked && (!!p.veil || s.bushes.some((b) => dist(b, p) < 1.24))
    if (!p.away && --p.c <= 0) {
      shoot(s, p, u.dmg, (p.kind === 2 ? 0.44 : 0.37) * (p.scan ? 1.25 : 1))
      p.c = Math.round(u.reload * (p.haste ? 0.71 : 1) * (p.jam ? 1.45 : 1))
    }
    s.drops = s.drops.filter((d) => {
      if (dist(d, p) > 0.85 || (d.type === 2 && p.card)) return true
      loot(s, p, d)
      return false
    })
  }
  s.shots = s.shots.filter((b) => {
    if (++b.age > 48) return false
    const dx = (Math.cos(b.a) * b.speed) / 4,
      dy = (Math.sin(b.a) * b.speed) / 4
    for (let i = 0; i < 4; i++) {
      b.x += dx
      b.y += dy
      if (b.x < 0 || b.x >= BR_W || b.y < 0 || b.y >= BR_H) return false
      const w = r.grid.get(key(b.x, b.y))
      let big = false
      if (w && w.t !== 'water') {
        if (w.t === 'brick') {
          r.revision++
          w.h--
          r.wallEdits.push([w.x, w.y, w.h])
          if (!w.h) {
            r.grid.delete(key(b.x, b.y))
            s.walls.splice(s.walls.indexOf(w), 1)
          }
        }
      } else {
        const o = s.players.find(
          (p) => p.h && p.id !== b.owner && dist(p, b) < 0.48,
        )
        if (!o) continue
        if (!o.shield) {
          const mult = (o.armor ? 0.75 : 1) * (o.fragile ? 1.2 : 1)
          o.h = Math.max(0, o.h - Math.round(b.dmg * mult))
          const attacker = s.players.find((p) => p.id === b.owner)
          if (attacker?.h && attacker.vamp)
            attacker.h = Math.min(attacker.max, attacker.h + 6)
        }
        if (!o.h) {
          big = true
          const attacker = s.players.find((p) => p.id === b.owner)
          if (attacker) attacker.kills++
          s.placements ??= []
          s.placements.push({
            id: o.id,
            name: o.name,
            kind: o.kind,
            kills: o.kills,
          })
        }
      }
      s.fx.push({ x: b.x, y: b.y, life: 10, big })
      return false
    }
    return true
  })
  for (const p of s.players)
    if (
      p.h &&
      s.time % 15 === 0 &&
      (s.radius === 0 || dist(p, zc) > s.radius)
    ) {
      p.h = Math.max(
        0,
        p.h - (s.radius === 0 ? 15 : 2 + Math.floor(s.time / 1350)),
      )
      if (!p.h) {
        s.placements ??= []
        s.placements.push({
          id: p.id,
          name: p.name,
          kind: p.kind,
          kills: p.kills,
        })
      }
    }
  const alive = s.players.filter((p) => p.h)
  s.alive = alive.length
  if (s.alive <= 1) {
    s.winner = alive[0]?.id ?? -1
    s.champion = alive[0]?.name
    if (alive[0]) {
      s.placements ??= []
      s.placements.push({
        id: alive[0].id,
        name: alive[0].name,
        kind: alive[0].kind,
        kills: alive[0].kills,
      })
    }
    s.end = 'royale'
    s.run = false
    r.expires = s.expires = Date.now() + ttl
  }
}

function inHeadlight(me, target) {
  const d = dist(me, target)
  if (d <= 2.3) return true
  if (d > (me.blind ? 4.2 : 6.2)) return false
  const ang = Math.atan2(target.y - me.y, target.x - me.x)
  const diff = Math.abs(Math.atan2(Math.sin(ang - me.a), Math.cos(ang - me.a)))
  return diff <= 0.4
}

export function broadcast(r) {
  const { walls, bushes, ...s } = r.s
  const night = biome(s.map).night
  const flareLit = (s.flare || 0) > 0
  for (const [id, ws] of r.clients) {
    if (ws.bufferedAmount > 65536) continue
    const me = s.players.find((p) => p.id === id)
    const visible = (p) => {
      if (p.id === id || s.end || !me?.h) return true
      if (me.scan || flareLit) return true
      if (p.hidden && dist(p, me) >= 3) return false
      if (night && !p.marked && !p.flash && !inHeadlight(me, p)) return false
      return true
    }
    const players = s.players.filter(visible)
    const shots = s.shots.filter(
      (b) => players.some((p) => p.id === b.owner) || b.age > 5,
    )
    const packet = { ...s, players, shots }
    if (ws.revision !== r.revision) {
      // One reliable, ordered delta per tick instead of serializing the
      // entire map for every bullet. A skipped frame forces a full snapshot.
      if (
        ws.ticket &&
        r.wallEdits?.length &&
        ws.revision === r.revision - r.wallEdits.length
      )
        packet.wallEdits = r.wallEdits
      else Object.assign(packet, { walls, bushes })
      ws.revision = r.revision
    }
    ws.send(
      JSON.stringify(packet, (_, v) =>
        typeof v === 'number' && !Number.isInteger(v)
          ? Math.round(v * 1000) / 1000
          : v,
      ),
    )
  }
  r.wallEdits = []
}
