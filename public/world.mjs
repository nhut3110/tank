export const BR_W = 52
export const BR_H = 34
export const BR_CENTER = { x: BR_W / 2, y: BR_H / 2 }

export const biomes = [
  {
    name: 'Rừng thông',
    effect: 'Cân bằng · Bụi rậm dày che khuất tốt',
    speedMul: 1,
    bulletMul: 1,
    dmgMul: 1,
    cdMul: 1,
    night: false,
    liquid: 'water',
    baseGround: 0,
  },
  {
    name: 'Hẻm đá đỏ',
    effect: 'Gió cát nóng · Đạn bay nhanh hơn 12%',
    speedMul: 1,
    bulletMul: 1.12,
    dmgMul: 1,
    cdMul: 1,
    night: false,
    liquid: 'water',
    baseGround: 1,
  },
  {
    name: 'Hồ băng',
    effect: 'Mặt băng trơn · Giảm 15% tốc độ di chuyển',
    speedMul: 0.85,
    bulletMul: 1,
    dmgMul: 1,
    cdMul: 1,
    night: false,
    liquid: 'ice',
    baseGround: 2,
  },
  {
    name: 'Đêm phục kích',
    effect: 'Bóng tối · Chỉ thấy địch trong luồng đèn pha hoặc rất gần',
    speedMul: 1,
    bulletMul: 1,
    dmgMul: 1,
    cdMul: 1,
    night: true,
    liquid: 'water',
    baseGround: 0,
  },
  {
    name: 'Đầm lầy độc',
    effect: 'Bùn lầy · Chậm 8% nhưng hồi chiêu nhanh hơn 15%',
    speedMul: 0.92,
    bulletMul: 1,
    dmgMul: 1,
    cdMul: 0.85,
    night: false,
    liquid: 'swamp',
    baseGround: 0,
  },
  {
    name: 'Miệng núi lửa',
    effect: 'Dung nham nóng · Tăng 12% sát thương toàn sân',
    speedMul: 1,
    bulletMul: 1,
    dmgMul: 1.12,
    cdMul: 1,
    night: false,
    liquid: 'lava',
    baseGround: 1,
  },
]

export const biome = (map) => biomes[map] || biomes[0]

export function normalizeSeed(v) {
  if (typeof v !== 'string') return ''
  return v
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 14)
}

export function randomSeed() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++)
    out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

export function hashSeed(str) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function makeRng(seed) {
  let a =
    (typeof seed === 'number' ? seed : hashSeed(String(seed || '0'))) >>> 0
  if (!a) a = 0x9e3779b9
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CALLSIGN_A = [
  'Sói',
  'Hổ',
  'Ưng',
  'Báo',
  'Rồng',
  'Cáo',
  'Sấm',
  'Lôi',
  'Bão',
  'Hỏa',
  'Băng',
  'Thép',
  'Bóng',
  'Tia',
  'Mãng',
  'Chiến',
  'Vệ',
  'Pháo',
  'Xạ',
  'Lốc',
]
const CALLSIGN_B = [
  'Thép',
  'Lửa',
  'Đêm',
  'Cát',
  'Tuyết',
  'Chớp',
  'Sét',
  'Xoáy',
  'Ưng',
  'Kỵ',
  'Binh',
  'Thủ',
  'Long',
  'Hổ',
  'Xà',
  'Ma',
  'Đỉnh',
  'Phong',
]

export function randomName() {
  const a = CALLSIGN_A[Math.floor(Math.random() * CALLSIGN_A.length)]
  let b = CALLSIGN_B[Math.floor(Math.random() * CALLSIGN_B.length)]
  if (b === a) b = 'Thép'
  const num =
    Math.random() < 0.65
      ? ' ' + String(Math.floor(1 + Math.random() * 98)).padStart(2, '0')
      : ''
  return (a + ' ' + b + num).slice(0, 16)
}

// Seeded procedural map for Defense & Survival (21x13), symmetric with guaranteed bot lanes.
export function generateSoloTerrain(map, mode, seed) {
  const rng = makeRng((seed || 'CLASSIC') + ':' + map + ':' + mode)
  const used = new Set()
  const walls = []
  const key = (x, y) => y * 21 + x
  const blocked = (x, y) => {
    if (x < 0 || x >= 21 || y < 1 || y >= 12) return true
    if (
      y === 1 &&
      (x === 0 ||
        x === 4 ||
        x === 7 ||
        x === 10 ||
        x === 13 ||
        x === 16 ||
        x === 20)
    )
      return true
    if (y >= 9 && x >= 6 && x <= 14) return true
    return used.has(key(x, y))
  }
  const putSym = (x, y, t) => {
    const mx = 20 - x
    if (blocked(x, y) || (mx !== x && blocked(mx, y))) return false
    const h = t === 'brick' ? 3 : 99
    used.add(key(x, y))
    walls.push({ x, y, t, h })
    if (mx !== x) {
      used.add(key(mx, y))
      walls.push({ x: mx, y, t, h })
    }
    return true
  }

  // Water / Ice / Swamp / Lava pools (skip on Red Mesa)
  if (map !== 1) {
    const pools = map === 2 || map === 4 ? 2 : 1
    for (let p = 0; p < pools; p++) {
      const cx = 1 + Math.floor(rng() * 7)
      const cy = 3 + Math.floor(rng() * 5)
      const len = 2 + Math.floor(rng() * 2)
      for (let i = 0; i < len; i++) putSym(cx + i, cy, 'water')
      if (rng() < 0.75) {
        const shift = rng() < 0.5 ? 0 : 1
        for (let i = 0; i < Math.max(1, len - 1); i++)
          putSym(cx + shift + i, cy + 1, 'water')
      }
    }
  }

  // Groves / Rock formations
  const propType = map === 1 || map === 5 ? 'rock' : 'tree'
  const clusters = map === 1 ? 5 : 4
  for (let c = 0; c < clusters; c++) {
    const cx = 1 + Math.floor(rng() * 8)
    const cy = 2 + Math.floor(rng() * 8)
    putSym(cx, cy, propType)
    if (rng() < 0.7) putSym(cx + 1, cy, rng() < 0.5 ? propType : 'rock')
    if (rng() < 0.5) putSym(cx, cy + 1, 'rock')
  }

  // Fortified brick bunkers & steel anchors
  for (let b = 0; b < 5; b++) {
    const bx = 1 + Math.floor(rng() * 8)
    const by = 2 + Math.floor(rng() * 8)
    const horiz = rng() < 0.65
    const n = 2 + Math.floor(rng() * 2)
    for (let i = 0; i < n; i++)
      putSym(bx + (horiz ? i : 0), by + (horiz ? 0 : i), 'brick')
    if (b < 2) putSym(bx + (horiz ? 0 : 1), by + (horiz ? 1 : 0), 'steel')
  }

  // Center tactical cover
  const midY = 3 + Math.floor(rng() * 4)
  for (let x = 9; x <= 11; x++) {
    if (!used.has(key(x, midY))) {
      used.add(key(x, midY))
      walls.push({ x, y: midY, t: 'brick', h: 3 })
    }
  }
  const steelY = midY <= 4 ? 7 : 3
  if (!used.has(key(10, steelY))) {
    used.add(key(10, steelY))
    walls.push({ x: 10, y: steelY, t: 'steel', h: 99 })
  }

  // Base protection wall in Defense mode
  if (!mode) {
    for (const [x, y] of [
      [9, 10],
      [10, 10],
      [11, 10],
      [9, 11],
      [11, 11],
      [9, 12],
      [11, 12],
    ]) {
      if (!used.has(key(x, y))) {
        used.add(key(x, y))
        walls.push({ x, y, t: 'brick', h: 3 })
      }
    }
  }
  return walls
}

// Seeded procedural map for Battle Royale (52x34), 180-degree rotationally symmetric.
export function generateBRLandscape(map, seed) {
  const rng = makeRng((seed || 'ROYALE') + ':BR:' + map)
  const used = new Set()
  const walls = []
  const bushes = []
  const key = (x, y) => y * BR_W + x
  const legal = (x, y) => {
    if (x < 2 || x >= BR_W - 2 || y < 2 || y >= BR_H - 2) return false
    // Keep exact center slightly open for dramatic final circles
    if (Math.hypot(x + 0.5 - BR_CENTER.x, y + 0.5 - BR_CENTER.y) < 3.2)
      return false
    return !used.has(key(x, y))
  }
  const putRot = (x, y, t) => {
    const rx = BR_W - 1 - x,
      ry = BR_H - 1 - y
    if (!legal(x, y) || ((rx !== x || ry !== y) && !legal(rx, ry))) return false
    const h = t === 'brick' ? 3 : 99
    used.add(key(x, y))
    walls.push({ x, y, t, h })
    if (rx !== x || ry !== y) {
      used.add(key(rx, ry))
      walls.push({ x: rx, y: ry, t, h })
    }
    return true
  }

  // Organic lakes / ice inlets / swamp pools / lava pools (except Red Mesa)
  if (map !== 1) {
    const lakeCount = map === 2 || map === 4 ? 3 : 2
    for (let l = 0; l < lakeCount; l++) {
      let cx = 6 + Math.floor(rng() * (BR_W - 14))
      let cy = 3 + Math.floor(rng() * (BR_H / 2 - 5))
      const steps = 4 + Math.floor(rng() * 4)
      for (let s = 0; s < steps; s++) {
        putRot(cx, cy, 'water')
        putRot(cx + 1, cy, 'water')
        if (rng() < 0.7) putRot(cx, cy + 1, 'water')
        cx += rng() < 0.65 ? 1 : -1
        cy += rng() < 0.55 ? 1 : 0
      }
    }
  }

  // Rock ridges & tree groves
  const isRocky = map === 1 || map === 5
  const ridgeCount = isRocky ? 10 : 7
  for (let r = 0; r < ridgeCount; r++) {
    let cx = 3 + Math.floor(rng() * (BR_W - 7))
    let cy = 2 + Math.floor(rng() * (BR_H / 2 - 3))
    const len = 3 + Math.floor(rng() * 3)
    const dir = rng() < 0.5 ? 1 : -1
    for (let i = 0; i < len; i++) {
      const t = isRocky ? 'rock' : rng() < 0.62 ? 'tree' : 'rock'
      putRot(cx, cy, t)
      if (rng() < 0.45) putRot(cx, cy + 1, 'rock')
      cx += dir
      if (rng() < 0.55) cy += 1
    }
  }

  // Fortified brick outposts & steel pillars
  for (let f = 0; f < 9; f++) {
    const fx = 4 + Math.floor(rng() * (BR_W - 9))
    const fy = 3 + Math.floor(rng() * (BR_H / 2 - 4))
    const horiz = rng() < 0.6
    const len = 2 + Math.floor(rng() * 2)
    for (let i = 0; i < len; i++)
      putRot(fx + (horiz ? i : 0), fy + (horiz ? 0 : i), 'brick')
    if (f < 5) putRot(fx + (horiz ? len : 0), fy + (horiz ? 0 : len), 'steel')
  }

  // Ambush bushes (extra dense on Pine Valley and Night Ambush)
  const bushCount = map === 0 || map === 3 ? 13 : 10
  for (let b = 0; b < bushCount; b++) {
    for (let tries = 0; tries < 30; tries++) {
      const bx = 3 + rng() * (BR_W - 6)
      const by = 2.5 + rng() * (BR_H / 2 - 3.5)
      if (
        used.has(key(Math.floor(bx), Math.floor(by))) ||
        bushes.some((o) => Math.hypot(o.x - bx, o.y - by) < 4.8)
      )
        continue
      bushes.push({ x: Math.round(bx * 10) / 10, y: Math.round(by * 10) / 10 })
      bushes.push({
        x: Math.round((BR_W - bx) * 10) / 10,
        y: Math.round((BR_H - by) * 10) / 10,
      })
      break
    }
  }

  return { walls, bushes }
}
