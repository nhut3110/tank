// HP, tiles/s, damage, reload ticks, active cooldown seconds.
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
    'Ẩn khỏi đối thủ ngoài 3 ô trong 3 giây.',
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
  'Tăng tốc + nạp chậm',
  'Hồi 25 + lộ vị trí',
]
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const center = { x: 21, y: 13 }
export function landscape(map) {
  const walls = [],
    bushes = []
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const at = (x, y) => ({ x: 21 + sx * x, y: 13 + sy * y })
      const row = (x, y, n, t, v = false) => {
        for (let i = 0; i < n; i++) {
          let p = at(x + (v ? 0 : i) + 0.5, y + (v ? i : 0) + 0.5)
          walls.push({
            x: p.x - 0.5,
            y: p.y - 0.5,
            t,
            h: t === 'brick' ? 3 : 99,
          })
        }
      }
      row(2, 3, 3, 'brick')
      row(6, 1, 2, 'rock', true)
      row(8, 6, 4, 'brick')
      row(14, 2, 3, 'steel', true)
      row(16, 9, 3, 'brick')
      row(3, 8, 3, map === 1 ? 'rock' : 'water', true)
      row(10, 10, 3, 'rock')
      row(18, 4, 2, 'rock')
      row(7, 8, 1, 'steel')
      if (map === 2) row(12, 1, 2, 'water')
      for (const pair of [
        [2, 6],
        [6, 5],
        [10, 2],
        [14, 8],
        [17, 1],
        [19, 7],
        [7, 11],
        [4, 1],
      ])
        bushes.push(at(...pair))
    }
  return { walls, bushes }
}
const key = (x, y) => Math.floor(x) + 42 * Math.floor(y)
export function startBR(r) {
  const s = r.s
  Object.assign(s, landscape(s.map), {
    delay: 90,
    radius: 25,
    alive: s.players.length,
  })
  r.grid = new Map(s.walls.map((w) => [key(w.x, w.y), w]))
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      for (const [x, y, type] of [
        [13, 6, 0],
        [5, 7, 2],
        [8, 3, 0],
        [1, 10, 0],
        [16, 4, 2],
      ])
        s.drops.push({ x: 21 + sx * x, y: 13 + sy * y, type })
    }
  const offset = Math.random() * Math.PI * 2
  s.players.forEach((p, i) => {
    const a = offset + (i * 2 * Math.PI) / s.players.length,
      unit = fleet[p.kind]
    let x, y
    for (let j = 0; j < 30; j++) {
      const b = a + 0.04 * (j % 2 ? 1 : -1) * Math.ceil(j / 2)
      x = Math.floor(21 + 16 * Math.cos(b)) + 0.5
      y = Math.floor(13 + 10 * Math.sin(b)) + 0.5
      if (
        !r.grid.has(key(x, y)) &&
        !s.drops.some((d) => dist(d, { x, y }) < 1.2) &&
        !s.players.slice(0, i).some((o) => dist(o, { x, y }) < 3)
      )
        break
    }
    Object.assign(p, {
      x,
      y,
      a: a + Math.PI,
      b: a + Math.PI,
      h: unit.h,
      max: unit.h,
      kills: 0,
      cd: 0,
      boost: 0,
      slow: 0,
      haste: 0,
      jam: 0,
      veil: 0,
      scan: 0,
      armor: 0,
      marked: 0,
      card: 0,
    })
  })
}
function shoot(s, p, dmg, speed, offset = 0) {
  s.shots.push({
    x: p.x,
    y: p.y,
    a: p.a + offset,
    owner: p.id,
    dmg,
    speed,
    age: 0,
  })
}
export function command(s, p, k) {
  if (!s.run || s.pause || s.delay || !p.h) return
  if (k.cmd === 'card' && p.card && [0, 1, 2].includes(k.i)) {
    p.card = 0
    if (k.i === 0) {
      p.haste = 210
      p.slow = 120
    }
    if (k.i === 1) {
      p.boost = 210
      p.jam = 120
    }
    if (k.i === 2) {
      p.h = Math.min(p.max, p.h + 25)
      p.marked = 150
    }
  }
  if (k.cmd !== 'skill' || p.cd) return
  const u = fleet[p.kind]
  p.cd = u.cd * 30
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
      p.h = Math.min(p.max, p.h + 24)
      break
    case 5:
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
      p.veil = 90
      break
    case 8:
      p.scan = 150
      break
    case 9:
      p.slow = p.jam = p.marked = 0
      p.armor = 120
      break
  }
}
export function circle(t) {
  // Four contractions separated by short looting windows.
  const radii = [25, 15, 9, 4, 0],
    i = Math.min(3, Math.floor(t / 900)),
    f = Math.min(1, Math.max(0, (t - i * 900 - 300) / 600))
  return radii[i] + (radii[i + 1] - radii[i]) * f
}
function loot(s, p, d) {
  if (d.type === 2) {
    p.card = 240
    return
  }
  if (d.type === 1) {
    p.shield = 75
    p.h = Math.min(p.max, p.h + 20)
    return
  }
  switch (Math.floor(Math.random() * 6)) {
    case 0:
      p.slow = 90
      break
    case 1:
      p.jam = 90
      break
    case 2:
      p.boost = 150
      break
    case 3:
      p.haste = 150
      break
    case 4:
      p.shield = 60
      break
    case 5:
      p.armor = 150
      break
  }
}
function supply(r, type) {
  const s = r.s
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2,
      d = Math.random() * Math.min(11, s.radius * 0.72)
    const x = Math.floor(21 + Math.cos(a) * d) + 0.5,
      y = Math.floor(13 + Math.sin(a) * d) + 0.5
    if (r.grid.has(key(x, y)) || s.drops.some((o) => dist(o, { x, y }) < 1))
      continue
    if (type === 1) s.plane = { x, y, eta: 150 }
    else s.drops.push({ x, y, type })
    break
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
  if (s.time % 600 === 120) supply(r, 1)
  if (s.time % 240 === 0) supply(r, s.time % 480 ? 0 : 2)
  if (s.plane && !--s.plane.eta) {
    s.drops.push({ x: s.plane.x, y: s.plane.y, type: 1 })
    s.plane = null
  }
  s.fx = s.fx.filter((f) => --f.life > 0)
  s.drops = s.drops.filter((d) => dist(d, center) <= s.radius + 1)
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
      'veil',
      'scan',
      'marked',
      'card',
    ])
      if (p[k] > 0) p[k]--
    const k = r.clients.get(p.id).input,
      u = fleet[p.kind]
    if (k.a != null) p.a = k.a
    if (k.x || k.y) {
      const free = (x, y) =>
        x > 0.4 &&
        x < 41.6 &&
        y > 0.4 &&
        y < 25.6 &&
        [-0.37, 0.37].every((dx) =>
          [-0.37, 0.37].every((dy) => !r.grid.has(key(x + dx, y + dy))),
        ) &&
        !s.players.some((o) => o !== p && o.h && dist(o, { x, y }) < 0.8)
      p.b = Math.atan2(k.y, k.x)
      const v = (u.speed / 30) * (p.boost ? 1.55 : 1) * (p.slow ? 0.65 : 1)
      const x = p.x + Math.cos(p.b) * v,
        y = p.y + Math.sin(p.b) * v
      if (free(x, p.y)) p.x = x
      if (free(p.x, y)) p.y = y
    }
    p.hidden =
      !p.marked && (!!p.veil || s.bushes.some((b) => dist(b, p) < 1.24))
    if (--p.c <= 0) {
      shoot(s, p, u.dmg, (p.kind === 2 ? 0.44 : 0.37) * (p.scan ? 1.25 : 1))
      p.c = Math.round(u.reload * (p.haste ? 0.71 : 1) * (p.jam ? 1.5 : 1))
    }
    s.drops = s.drops.filter((d) => {
      if (dist(d, p) > 0.8 || (d.type === 2 && p.card)) return true
      loot(s, p, d)
      return false
    })
  }
  s.shots = s.shots.filter((b) => {
    if (++b.age > 42) return false
    const dx = (Math.cos(b.a) * b.speed) / 4,
      dy = (Math.sin(b.a) * b.speed) / 4
    for (let i = 0; i < 4; i++) {
      b.x += dx
      b.y += dy
      if (b.x < 0 || b.x >= 42 || b.y < 0 || b.y >= 26) return false
      const w = r.grid.get(key(b.x, b.y))
      let big = false
      if (w && w.t !== 'water') {
        if (w.t === 'brick') {
          r.revision++
          if (!--w.h) {
            r.grid.delete(key(b.x, b.y))
            s.walls.splice(s.walls.indexOf(w), 1)
          }
        }
      } else {
        const o = s.players.find(
          (p) => p.h && p.id !== b.owner && dist(p, b) < 0.48,
        )
        if (!o) continue
        if (!o.shield)
          o.h = Math.max(0, o.h - Math.round(b.dmg * (o.armor ? 0.75 : 1)))
        if (!o.h) {
          big = true
          const attacker = s.players.find((p) => p.id === b.owner)
          if (attacker) attacker.kills++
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
      (s.radius === 0 || dist(p, center) > s.radius)
    )
      p.h = Math.max(
        0,
        p.h - (s.radius === 0 ? 15 : 2 + Math.floor(s.time / 900)),
      )
  const alive = s.players.filter((p) => p.h)
  s.alive = alive.length
  if (s.alive <= 1) {
    s.winner = alive[0]?.id ?? -1
    s.champion = alive[0]?.name
    s.end = 'royale'
    s.run = false
    r.expires = s.expires = Date.now() + ttl
  }
}
export function broadcast(r) {
  const { walls, bushes, ...s } = r.s
  for (const [id, ws] of r.clients) {
    if (ws.bufferedAmount > 65536) continue
    const me = s.players.find((p) => p.id === id)
    const visible = (p) =>
      !p.hidden ||
      p.id === id ||
      s.end ||
      (me.h && (me.scan || dist(p, me) < 3))
    const players = s.players.filter(visible)
    const shots = s.shots.filter(
      (b) => players.some((p) => p.id === b.owner) || b.age > 5,
    )
    const packet = { ...s, players, shots }
    if (ws.revision !== r.revision) {
      Object.assign(packet, { walls, bushes })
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
}
