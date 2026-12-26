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

// Each 8x8 plan has several entrances. Digits occupy a 2x2 footprint.
// # breaching wall, + steel, ^ grove, o boulder, ~ liquid.
const districts = [
  // Relay station, exposed center and flanking fire steps.
  [
    '.##+....',
    '.......o',
    '..0...##',
    '.......+',
    '........',
    '+#..##..',
    '.....o..',
    '...^..^.',
  ],
  // Motor pool with two hangars separated by a service alley.
  [
    '...##+..',
    '.1...4..',
    '........',
    '........',
    '+#....#+',
    '...oo...',
    '........',
    '.##..+..',
  ],
  // Field hospital and a staggered set of trenches.
  [
    '..^..^^.',
    '+.......',
    '#..2....',
    '......##',
    '........',
    '.##+..o.',
    '......^.',
    '..o.....',
  ],
  // Fuel yard. Fire across the channel, push around either end.
  [
    '..#+....',
    '......3.',
    '.~~.....',
    '.~~~....',
    '..~~..+#',
    '........',
    'o..##...',
    'o.....^.',
  ],
  // Supply depot with a breakable shortcut.
  [
    '.+...##.',
    '.#......',
    '....4..+',
    '.......#',
    '..##....',
    '.o......',
    '.o...##.',
    '....+...',
  ],
  // Strongpoint with two open corners and a central bunker.
  [
    '..+##...',
    '..#...o.',
    '......^.',
    '...5....',
    '........',
    '.^....#.',
    '.o...#+.',
    '...#....',
  ],
  // Picket and a rocky switchback.
  [
    '....^...',
    '.6..oo..',
    '.....o..',
    '.......+',
    '.#+....#',
    '....##..',
    'o.......',
    '.^....^.',
  ],
  // Power plant. Two firing angles from the substation.
  [
    'o.....##',
    '...7....',
    '.......+',
    '.#...#..',
    '.+......',
    '....8...',
    '........',
    '^^....#.',
  ],
  // Ruined village with a diagonal street.
  [
    '...#.o..',
    '.8...^..',
    '.......#',
    '....#..+',
    '..#.....',
    '.....6..',
    '.#......',
    '.+..o...',
  ],
  // Woodland pass.
  [
    '..oo....',
    '..^..#+.',
    '.^......',
    '.......^',
    '..~~..oo',
    '..~~~...',
    '+.......',
    '#....^^.',
  ],
  // Flooded quarry with a two-tile crossing.
  [
    '...~~..o',
    '.o.~~~..',
    '.o..~...',
    '.......#',
    '..+....+',
    '..#..~~.',
    '.....~~.',
    '^...o...',
  ],
  // Checkpoint with removable gates.
  [
    '.o....+.',
    '...##.#.',
    '.^....#.',
    '........',
    '#...+...',
    '+...#.^.',
    '..o...o.',
    '..^.....',
  ],
]

export function generateBRLandscape(map, seed) {
  const rng = makeRng((seed || 'ROYALE') + ':BR:' + map)
  const roll = (n) => Math.floor(rng() * n)
  const shuffle = (values) => {
    for (let i = values.length - 1; i > 0; i--) {
      const j = roll(i + 1)
      ;[values[i], values[j]] = [values[j], values[i]]
    }
    return values
  }
  const W = BR_W,
    H = BR_H,
    cells = Array(W * H),
    bushes = []
  const arid = map === 1 || map === 5
  const types = {
    '+': 'steel',
    '#': 'brick',
    o: 'rock',
    '^': arid ? 'rock' : 'tree',
    '~': map === 1 ? 'rock' : 'water',
  }
  function put(x, y, t) {
    const w = { x, y, t, h: t === 'brick' ? 3 : 99 }
    cells[y * W + x] = w
    return w
  }
  // Deal the landmarks without replacement. The center is always contested.
  const plans = shuffle([
    ...districts.keys(),
    roll(9),
    roll(9),
    map === 2 || map === 4 ? 10 : roll(9),
  ])
  const focal = plans.findIndex((id) => id === 5 || id === 0 || id === 7)
  ;[plans[7], plans[focal]] = [plans[focal], plans[7]]
  const sites = []
  for (let i = 0; i < plans.length; i++) {
    const plan = districts[plans[i]],
      col = i % 5,
      row = Math.floor(i / 5)
    const left = 1 + col * 10 + (col >= 3 ? 1 : 0) + roll(2)
    const top = 1 + row * 11 + roll(3)
    const turns = roll(4),
      flip = roll(2)
    function point(x, y, size = 1) {
      if (flip) x = 8 - size - x
      for (let n = 0; n < turns; n++) [x, y] = [8 - size - y, x]
      return [left + x, top + y]
    }
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const c = plan[y][x]
        if (c === '.') continue
        if (types[c]) put(...point(x, y), types[c])
        else {
          const [a, b] = point(x, y, 2)
          for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 2; dx++) put(a + dx, b + dy, 'building')
          cells[b * W + a].art = Number(c)
        }
      }
    sites.push([left + 4, top + 4])
  }

  // Break long sight lines in open ground first. Leave continuous space for
  // rotation along the perimeter and keep the entrances of the plans usable.
  const offsets = [1, -1, W, -W]
  const candidates = []
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const k = y * W + x
      if (cells[k]) continue
      let space = 0
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) if (!cells[k + i + j * W]) space++
      candidates.push([k, space + rng() * 5])
    }
  candidates.sort((a, b) => b[1] - a[1])
  let groups = 0
  for (const [k] of candidates) {
    if (cells[k] || offsets.some((d) => cells[k + d])) continue
    const x = k % W,
      y = Math.floor(k / W)
    if (x === 1 || x === W - 2 || y === 1 || y === H - 2) {
      if (rng() < 0.55) continue
    }
    const axis = offsets[roll(4)],
      side = Math.abs(axis) === 1 ? W : 1
    const shape = roll(3)
    const group =
      shape === 0 ? [0, axis] : shape === 1 ? [0, axis, side] : [0, axis, -axis]
    if (
      group.some((d) => {
        const a = k + d
        return (
          a % W < 1 ||
          a % W >= W - 1 ||
          a < W ||
          a >= W * (H - 1) ||
          offsets.some((t) => cells[a + t])
        )
      })
    )
      continue
    const field = rng() < 0.58
    group.forEach((d, j) => {
      const a = k + d
      const type = field
        ? !arid && rng() < 0.58
          ? 'tree'
          : 'rock'
        : j === 0 && rng() < 0.5
          ? 'steel'
          : 'brick'
      put(a % W, Math.floor(a / W), type)
    })
    if (++groups === 46) break
  }

  // Remove tight dead ends and carve through incidental enclosed pockets.
  // Whole buildings are immutable. All tanks fit through one clear tile.
  const open = new Uint8Array(W * H),
    queue = new Int32Array(W * H)
  const neighbours = (k) =>
    offsets.filter(
      (d) =>
        k + d >= 0 &&
        k + d < cells.length &&
        (d !== 1 || k % W !== W - 1) &&
        (d !== -1 || k % W !== 0),
    )
  function carve(k) {
    const near = neighbours(k).filter(
      (d) => cells[k + d] && cells[k + d].t !== 'building',
    )
    if (!near.length) return false
    const d = near.find((d) => open[k + d + d]) ?? near[0]
    cells[k + d] = undefined
    return true
  }
  let again
  do {
    open.fill(0)
    open[0] = 1
    queue[0] = 0
    let head = 0,
      tail = 1
    while (head < tail) {
      const k = queue[head++]
      for (const d of neighbours(k))
        if (!cells[k + d] && !open[k + d]) {
          open[k + d] = 1
          queue[tail++] = k + d
        }
    }
    again = false
    for (let k = W + 1; k < cells.length - W; k++) {
      if (cells[k] || k % W === 0 || k % W === W - 1) continue
      if (!open[k] || offsets.filter((d) => !cells[k + d]).length < 2)
        if (carve(k)) again = true
    }
  } while (again)

  // Hide approaches to cover, never stack foliage over solid geometry.
  for (const [cx, cy] of sites) {
    const goal = map === 0 || map === 3 ? 3 : 2
    let count = 0
    for (let n = 0; n < 85 && count < goal; n++) {
      const x = cx + roll(10) - 5,
        y = cy + roll(10) - 5,
        k = y * W + x
      if (
        x < 1 ||
        x >= W - 1 ||
        y < 1 ||
        y >= H - 1 ||
        cells[k] ||
        offsets.some((d) => cells[k + d])
      )
        continue
      if (n < 32 && !offsets.some((d) => cells[k + d * 2])) continue
      if (bushes.some((b) => (b.x - x - 0.5) ** 2 + (b.y - y - 0.5) ** 2 < 12))
        continue
      bushes.push({ x: x + 0.5, y: y + 0.5 })
      count++
    }
  }
  return { walls: cells.filter(Boolean), bushes }
}
