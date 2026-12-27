import { landscape, fleet, ARENA_W, ARENA_H } from './royale.mjs'
import { screenAngle, tileWidth as X, tileHeight as Y } from './aim.mjs'
import { terrain } from './core.mjs'
import { biome, BR_CENTER, makeRng } from './world.mjs'

const load = (name) => {
  const i = new Image()
  i.src = '/' + name + '.webp'
  return i
}
const grounds = ['pine', 'mesa', 'ice'].map(load),
  armor = load('vehicles'),
  outposts = load('outposts'),
  props = load('objects')
const tau = Math.PI * 2,
  W = 21 * X,
  H = 13 * Y,
  BW = ARENA_W * X,
  BH = ARENA_H * Y
const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
export const lowEnd =
  typeof navigator !== 'undefined' &&
  ((navigator.hardwareConcurrency || 4) <= 4 ||
    (navigator.deviceMemory || 4) <= 3)

const surface = (w, h) => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
const spriteSize = lowEnd ? 144 : 192
const hulls = [],
  guns = [],
  glowCache = new Map()
let shadowSprite = null,
  streakAlly = null,
  streakFoe = null,
  aimOwn = null,
  aimLock = null

function makeShadowSprite() {
  const s = surface(64, 64),
    ctx = s.getContext('2d'),
    grad = ctx.createRadialGradient(32, 32, 3.2, 32, 32, 32)
  grad.addColorStop(0, '#171516ba')
  grad.addColorStop(0.7, '#1714175a')
  grad.addColorStop(1, '#14131200')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  return s
}

function makeStreakSprite(col) {
  const s = surface(36, 8),
    ctx = s.getContext('2d'),
    grad = ctx.createLinearGradient(0, 0, 36, 0)
  grad.addColorStop(0, col + '00')
  grad.addColorStop(1, col)
  ctx.fillStyle = grad
  ctx.fillRect(0, 1, 36, 6)
  return s
}

function makeAimSprite(col, dashed) {
  const s = surface(8, 120),
    ctx = s.getContext('2d'),
    grad = ctx.createLinearGradient(0, 120, 0, 0)
  grad.addColorStop(0, col + 'ea')
  grad.addColorStop(1, col + '00')
  ctx.strokeStyle = grad
  ctx.lineWidth = dashed ? 2 : 3
  if (dashed) ctx.setLineDash([5, 7])
  ctx.beginPath()
  ctx.moveTo(4, 120)
  ctx.lineTo(4, 0)
  ctx.stroke()
  return s
}

// Keep gun pivot and track origin independent. The turret overlaps the hatch, not the treads.
function prepareUnits() {
  shadowSprite = makeShadowSprite()
  streakAlly = makeStreakSprite('#ffb317')
  streakFoe = makeStreakSprite('#ff4015')
  aimOwn = makeAimSprite('#fff9d9', true)
  aimLock = makeAimSprite('#ff522a', false)
  const u = armor.width / 4,
    v = armor.height / 3,
    k = spriteSize / 220
  for (let i = 0; i < 12; i++) {
    const hull = surface(spriteSize, spriteSize),
      gun = surface(spriteSize, spriteSize),
      g = hull.getContext('2d'),
      a = gun.getContext('2d')
    const drawImg = (ctx) =>
      ctx.drawImage(
        armor,
        (i % 4) * u,
        Math.floor(i / 4) * v,
        u,
        v,
        -108,
        -111,
        216,
        216,
      )
    const half = [39, 46, 40, 43, 40, 35, 42, 38, 37, 38, 40, 39][i]
    const radius = i === 3 || i === 8 ? 37 : i === 7 ? 28 : 20
    for (const ctx of [g, a]) {
      ctx.scale(k, k)
      ctx.translate(110, 110)
      ctx.imageSmoothingQuality = 'high'
    }
    g.save()
    g.beginPath()
    g.rect(-108, -74, 216, 181)
    g.clip()
    drawImg(g)
    g.restore()
    g.fillStyle = '#242733'
    g.beginPath()
    g.roundRect(-12, -74, 24, 33, 4)
    g.fill()
    g.fillStyle = '#13191e'
    g.beginPath()
    g.ellipse(0, -3, half - 1, 42, 0, 0, tau)
    g.fill()
    g.strokeStyle = '#33404d'
    g.lineWidth = 3
    g.stroke()
    a.save()
    a.beginPath()
    a.rect(-14, -110, 28, 69)
    a.roundRect(-half, -52, half * 2, 94, radius)
    a.clip()
    drawImg(a)
    a.restore()
    hulls.push(hull)
    guns.push(gun)
  }
}

export const ready = Promise.all(
  [outposts, props, armor, ...grounds].map((i) => i.decode()),
).then(prepareUnits)

function circle(g, x, y, r, fill, stroke, line = 1) {
  g.beginPath()
  g.arc(x, y, r, 0, tau)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = line
    g.stroke()
  }
}

// Cache soft radial sprites so GPUs blit instead of allocating gradients per frame.
function glow(g, x, y, r, color) {
  let sprite = glowCache.get(color)
  if (!sprite) {
    sprite = surface(64, 64)
    const ctx = sprite.getContext('2d'),
      grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, color)
    grad.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    if (glowCache.size < 64) glowCache.set(color, sprite)
  }
  g.drawImage(sprite, x - r, y - r, r * 2, r * 2)
}

function shadow(g, x, y, w, h) {
  if (!shadowSprite) return
  g.drawImage(shadowSprite, x + 5 - w, y + 6 - h, w * 2, h * 2)
}

function asset(g, i, x, y, w, h = w, rotation = 0) {
  const u = props.width / 4
  g.save()
  g.translate(x, y)
  if (rotation) g.rotate(rotation)
  g.drawImage(
    props,
    (i % 4) * u + 2,
    Math.floor(i / 4) * u + 2,
    u - 4,
    u - 4,
    -w / 2,
    -h / 2,
    w,
    h,
  )
  g.restore()
}

// Follow only exposed cell edges. Supports water, ice, toxic swamp and molten lava palettes.
function lakes(g, s) {
  const cells = s.walls.filter((w) => w.t === 'water')
  if (!cells.length) return
  const env = biome(s.map),
    liq = env.liquid
  const ice = liq === 'ice',
    swamp = liq === 'swamp',
    lava = liq === 'lava'
  const outline = new Path2D(),
    edges = new Map(),
    pinch = new Set(),
    rim = []
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  const cellSet = new Set(cells.map((c) => c.y * 64 + c.x))
  const has = (x, y) => cellSet.has(y * 64 + x)
  for (const { x, y } of cells) {
    minX = Math.min(minX, x * X)
    minY = Math.min(minY, y * Y)
    maxX = Math.max(maxX, (x + 1) * X)
    maxY = Math.max(maxY, (y + 1) * Y)
    for (const [dx, dy, a, b, c, d] of [
      [0, -1, 0, 0, 1, 0],
      [1, 0, 1, 0, 1, 1],
      [0, 1, 1, 1, 0, 1],
      [-1, 0, 0, 1, 0, 0],
    ]) {
      if (has(x + dx, y + dy)) continue
      const start = (y + b) * 64 + x + a
      if (!edges.has(start)) edges.set(start, [])
      edges.get(start).push((y + d) * 64 + x + c)
    }
  }
  for (const [id, list] of edges) if (list.length > 1) pinch.add(id)
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const pt = (id) => {
    const x = (id % 64) * X,
      y = Math.floor(id / 64) * Y
    if (pinch.has(id)) return [x, y]
    return [x + 4 * Math.sin(id * 9), y + 4 * Math.cos(id * 11)]
  }
  while (edges.size) {
    const start = edges.keys().next().value
    let id = start,
      previous = null
    const ring = []
    while (edges.has(id)) {
      const choices = edges.get(id)
      const right = { 1: 64, 64: -1, '-1': -64, '-64': 1 }[id - previous]
      const index = choices.findIndex((v) => v - id === right)
      const next = choices.splice(Math.max(0, index), 1)[0]
      const p = pt(id),
        q = mid(p, pt(next))
      ring.push(p, q)
      if (
        !pinch.has(id) &&
        !pinch.has(next) &&
        ((id + next) % 5 === 1 || id % 3 === 0)
      )
        rim.push(q)
      if (!choices.length) edges.delete(id)
      previous = id
      id = next
      if (id === start) break
    }
    outline.moveTo(...mid(ring.at(-1), ring[0]))
    ring.forEach((point, i) =>
      outline.quadraticCurveTo(
        ...point,
        ...mid(point, ring[(i + 1) % ring.length]),
      ),
    )
    outline.closePath()
  }
  const water = g.createLinearGradient(minX, minY, maxX, maxY)
  if (lava) {
    water.addColorStop(0, '#5a1106')
    water.addColorStop(0.5, '#c9330a')
    water.addColorStop(1, '#ff981a')
  } else if (swamp) {
    water.addColorStop(0, '#173e24')
    water.addColorStop(0.55, '#2b6f36')
    water.addColorStop(1, '#58b347')
  } else if (ice) {
    water.addColorStop(0, '#244b78')
    water.addColorStop(0.55, '#3887b8')
    water.addColorStop(1, '#5aa4cf')
  } else {
    water.addColorStop(0, '#15636b')
    water.addColorStop(0.55, '#107075')
    water.addColorStop(1, '#248c83')
  }
  const bankPalette = lava
    ? [
        ['#26100a70', 22],
        ['#4a251c', 14],
        ['#7a3118', 8],
        ['#ff9933', 3.5],
      ]
    : swamp
      ? [
          ['#1a2b1460', 20],
          ['#3a4d24', 13],
          ['#5b7334', 8],
          ['#b5f576', 3.5],
        ]
      : ice
        ? [
            ['#6f829c45', 20],
            ['#e8f5ff', 13],
            ['#b6defa', 8],
            ['#e6fff6', 3.5],
          ]
        : [
            ['#51372050', 20],
            ['#857341', 13],
            ['#c7ac72', 8],
            ['#e6fff6', 3.5],
          ]
  g.save()
  g.lineJoin = 'round'
  g.lineCap = 'round'
  for (const [col, width] of bankPalette) {
    g.strokeStyle = col
    g.lineWidth = width
    g.stroke(outline)
  }
  g.fillStyle = water
  g.fill(outline)
  g.save()
  g.clip(outline)
  const shallowCol = lava
    ? '#ffd35430'
    : swamp
      ? '#b3ff6628'
      : ice
        ? '#a7f7ff2c'
        : '#8bffde30'
  for (const width of [72, 44, 27, 13, 5]) {
    g.lineWidth = width
    g.strokeStyle = shallowCol
    g.stroke(outline)
  }
  for (const { x, y } of cells) {
    for (let j = 0; j < 14; j++) {
      const a = x * X + ((j * 29 + y * 17) % 64),
        b = y * Y + ((j * 17 + x * 13) % 56)
      g.strokeStyle = lava
        ? j % 3
          ? '#ffe07366'
          : '#38090455'
        : swamp
          ? j % 3
            ? '#c7ff8c44'
            : '#0c241444'
          : j % 3
            ? '#ddffff42'
            : '#002e5033'
      g.lineWidth = j % 4 === 0 ? 2.2 : 1
      g.beginPath()
      g.moveTo(a, b)
      g.bezierCurveTo(a + 6, b - 2, a + 10, b + 2, a + 15, b)
      g.stroke()
    }
    if (swamp && (x + y) % 2 === 0) {
      circle(g, x * X + 28, y * Y + 26, 6, '#96ff6655', '#d8ff9988', 1.2)
      circle(g, x * X + 44, y * Y + 38, 3.5, '#96ff6655')
    }
    if (!ice && !lava && !swamp && !has(x, y + 1)) {
      for (const [dx, dy, r] of [
        [42, 40, 6],
        [34, 45, 3],
        [51, 35, 3],
      ]) {
        circle(g, x * X + dx, y * Y + dy, r, '#42734b')
        circle(g, x * X + dx, y * Y + dy - 1, r * 0.85, '#94bc59')
      }
    }
  }
  g.restore()
  g.restore()
  for (const [x, y] of rim) {
    const size = (ice ? 18 : 20) + Math.sin(y + x) * 7
    asset(g, ice ? 11 : lava ? 9 : 5, x, y, size, size * 0.86, 0.13 * x)
    if (!ice && !lava) asset(g, 4, x - 10, y + 4, size * 0.7)
  }
}

function prop(g, w, m) {
  if (w.t === 'water') return
  if (w.t === 'building') return facility(g, w)
  const x = w.x * X + 32,
    y = w.y * Y + 28
  const noise = Math.sin(x * 11 + y * 17)
  const bgIdx = biome(m).baseGround
  if (w.t === 'rock' || w.t === 'tree') {
    const tree = w.t === 'tree',
      size = tree ? 110 + noise * 10 : 87 + noise * 6
    shadow(g, x + 5, y + 6, size * 0.55, size * 0.36)
    asset(
      g,
      tree ? (bgIdx === 2 ? 10 : noise < 0 ? 6 : 7) : [5, 9, 11][bgIdx],
      x,
      y - (tree ? 15 : 4),
      size,
      size * 0.92,
      noise * 0.22,
    )
  } else {
    const metal = w.t === 'steel'
    shadow(g, x + 2, y, 46, 37)
    if (w.h === 1) {
      asset(g, 3, x, y, 76, 67, noise)
    } else {
      asset(
        g,
        metal ? 1 : 0,
        x,
        y - 4,
        metal ? 82 : 81,
        metal ? 76 : 77,
        metal ? 0 : noise * 0.039,
      )
      if (w.h === 2) {
        asset(g, 3, x + 11, y + 9, 46, 39, noise)
        glow(g, x + 4, y, 23, '#1e130cb0')
      }
    }
  }
}

function bush(g, b, m) {
  const x = X * b.x,
    y = Y * b.y,
    seed = Math.sin(x * 31 + y)
  const bgIdx = biome(m).baseGround
  shadow(g, x + 3, y, 95, 65)
  for (const [a, d, w] of [
    [-32, -17, 91],
    [31, -14, 92],
    [-22, 18, 88],
    [26, 16, 81],
    [3, -5, 94],
  ]) {
    asset(
      g,
      [4, 8, 10][bgIdx],
      x + a + seed * 6,
      y + d - 5 + seed * 3,
      w,
      w * 0.87,
      Math.sin(a + seed * 5) * 0.44,
    )
  }
}

// Continue the same terrain into a hand-dressed, shaded perimeter. No reflected
// copies of roads, trees or cliffs. The nearest row marks the collision line.
function outskirts(g, base, w, h, rng) {
  const palette = [
    [6, 7, 6, 5, 4],
    [9, 9, 8, 9],
    [10, 11, 10, 10],
  ][base]
  for (const [x, y, n, dx, dy] of [
    [0, 0, w, 0, -1],
    [w, 0, h, 1, 0],
    [0, h, w, 0, 1],
    [0, 0, h, -1, 0],
  ]) {
    for (let row = 1; row >= 0; row--) {
      for (let i = -42; i < n + 65; i += 29 + rng() * 27) {
        const size = (row ? 110 : 76) + rng() * 52
        const d = (row ? 106 : 43) + rng() * 24
        const px = x + Math.abs(dy) * i + dx * d,
          py = y + Math.abs(dx) * i + dy * d
        const sprite = palette[Math.floor(rng() * palette.length)]
        shadow(g, px, py, size * 0.73, size * 0.58)
        asset(g, sprite, px, py, size, size * 0.93, (rng() - 0.5) * 0.88)
      }
    }
  }
}
function facility(g, w) {
  if (w.art == null) return
  const x = (w.x + 1) * X,
    y = (w.y + 1) * Y
  const n = w.art
  const u = outposts.width / 3
  shadow(g, x + 4, y + 7, 109, 80)
  // Set the base precisely on the 2x2 footprint. The antenna and flag can
  // overhang the roof to the north without covering the road below.
  const tall = n === 0 || n === 6
  const width = n === 6 ? 182 : n === 0 ? 168 : 153,
    height = tall ? 146 : 137
  g.drawImage(
    outposts,
    (n % 3) * u + 3,
    Math.floor(n / 3) * u + 3,
    u - 6,
    u - 6,
    x - width / 2,
    y + 65 - height,
    width,
    height,
  )
}

function serviceYards(g, s, base, rng) {
  const sites = s.walls.filter((w) => w.art != null)
  g.save()
  g.lineCap = 'round'
  // A short pair of worn track prints joins neighboring facilities.
  for (const site of sites) {
    let dest,
      best = 14 * 14
    for (const other of sites) {
      if (other.x <= site.x) continue
      const d = (site.x - other.x) ** 2 + (site.y - other.y) ** 2
      if (d < best) {
        best = d
        dest = other
      }
    }
    if (!dest) continue
    const x = (site.x + 1) * X,
      y = (site.y + 1) * Y,
      tx = (dest.x + 1) * X,
      ty = (dest.y + 1) * Y
    const a = Math.atan2(ty - y, tx - x)
    const bend = (rng() - 0.5) * 190
    const track = (shift, weight, color) => {
      const dx = -Math.sin(a) * shift,
        dy = Math.cos(a) * shift
      g.beginPath()
      g.moveTo(x + dx, y + dy)
      g.bezierCurveTo(
        x + (tx - x) * 0.3 + dx,
        y + bend + dy,
        x + (tx - x) * 0.7 + dx,
        ty - bend + dy,
        tx + dx,
        ty + dy,
      )
      g.lineWidth = weight
      g.strokeStyle = color
      g.stroke()
    }
    track(0, 54, '#68442a19')
    track(0, 48, base === 2 ? '#fffbff46' : '#f7c47b42')
    for (const offset of [-14, 14]) {
      track(offset, 9, '#613f2929')
      g.setLineDash([2, 5])
      track(offset, 8, '#42362732')
      g.setLineDash([])
    }
  }
  for (const site of sites) {
    const x = (site.x + 1) * X,
      y = (site.y + 1) * Y
    g.save()
    g.translate(x, y)
    const grad = g.createRadialGradient(0, 0, 46, 0, 0, 151)
    grad.addColorStop(0, '#3127218c')
    grad.addColorStop(1, '#41231d00')
    g.fillStyle = grad
    g.fillRect(-152, -152, 304, 304)
    g.fillStyle = '#39373580'
    g.beginPath()
    g.roundRect(-78, -63, 156, 137, 12)
    g.fill()
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        g.fillStyle = ['#ada4909e', '#979180a6', '#b0aca497'][
          Math.floor(rng() * 3)
        ]
        g.fillRect(i * 51 - 25, j * 44 - 17, 49, 42)
      }
    }
    g.fillStyle = '#fff1bcab'
    for (const side of [-1, 1]) {
      g.fillRect(side * 71 - 2, 43, 4, 22)
      g.fillRect(side * 62 - 11, 62, 22, 3)
    }
    g.restore()
  }
  g.restore()
}

function ground(g, s, w, h, thumbnail = false) {
  const m = s.map,
    env = biome(m),
    base = env.baseGround
  const rng = makeRng('terrain:' + m + ':' + s.seed)
  const edgeY = w > W ? 198 : margin
  g.drawImage(grounds[base], -margin, -edgeY, w + 2 * margin, h + 2 * edgeY)
  if (w > W) serviceYards(g, s, base, rng)
  if (!thumbnail) outskirts(g, base, w, h, rng)
  // Biome color grading baked once into the static ground cache (zero per-frame cost!).
  if (m === 3) {
    g.fillStyle = '#07182ba8'
    g.fillRect(-margin, -margin, w + margin * 2, h + margin * 2)
  } else if (m === 4) {
    g.fillStyle = '#15361d73'
    g.fillRect(-margin, -margin, w + margin * 2, h + margin * 2)
  } else if (m === 5) {
    g.fillStyle = '#290d0b82'
    g.fillRect(-margin, -margin, w + margin * 2, h + margin * 2)
  }
  for (const [x, y, dx, dy] of [
    [0, 0, -1, 0],
    [0, 0, 0, -1],
    [w, 0, 1, 0],
    [0, h, 0, 1],
  ]) {
    const tint = g.createLinearGradient(
      x - dx * 14,
      y - dy * 14,
      x + dx * margin,
      y + dy * margin,
    )
    tint.addColorStop(0, '#05101300')
    tint.addColorStop(0.36, '#06151d7d')
    tint.addColorStop(1, '#051013')
    g.fillStyle = tint
    g.fillRect(-margin, -margin, w + margin * 2, h + margin * 2)
  }
  lakes(g, s)
  for (let i = 0; i < s.walls.length; i++)
    if (s.walls[i].t !== 'brick') prop(g, s.walls[i], m)
  if (s.bushes)
    for (let i = 0; i < s.bushes.length; i++) bush(g, s.bushes[i], m)
}

function inView(x, y, pad = 120) {
  return (
    x + pad >= -ox &&
    x - pad <= width - ox &&
    y + pad >= -oy &&
    y - pad <= height - oy
  )
}

function structures(g, s) {
  for (let i = 0; i < s.walls.length; i++) {
    const w = s.walls[i]
    if (w.t === 'brick' && inView(w.x * X + 32, w.y * Y + 28, 96))
      prop(g, w, s.map)
  }
  if (s.base) {
    shadow(g, W / 2, H - 80, 53, 42)
    asset(g, 2, W / 2, H - 89, 89, 86)
    bar(g, W / 2, H - 46, s.base.h / 8, '#5ad8ff', 58)
  }
}

function bar(g, x, y, f, col, width) {
  g.fillStyle = '#061318dd'
  g.beginPath()
  g.roundRect(x - width / 2 - 2, y - 2, width + 4, 8, 3)
  g.fill()
  g.fillStyle = col
  g.fillRect(x - width / 2, y, width * clamp(f, 0, 1), 4)
}

export function preview(canvas, map, mode, seed = '') {
  const br = mode === 2
  const w = br ? BW : W,
    h = br ? BH : H
  const s = {
    map,
    seed,
    ...(br
      ? landscape(map, seed)
      : { walls: terrain(map, mode, seed), base: mode ? null : { h: 8 } }),
  }
  canvas.width = 504
  canvas.height = 278
  const ctx = canvas.getContext('2d')
  ctx.scale(504 / w, 278 / h)
  ox = oy = 0
  width = w
  height = h
  ground(ctx, s, w, h, true)
  structures(ctx, s)
  if (biome(map).night) {
    ctx.fillStyle = '#030a186e'
    ctx.fillRect(0, 0, w, h)
  }
}

function pickup(g, d, s, br) {
  const x = d.x * X,
    y = d.y * Y
  if (!inView(x, y, 70)) return
  const wave = Math.sin(s.time * 0.105 + d.x)
  if (d.type === 3) {
    // Rare Night Super Flare pickup: pulsing crimson beacon + flare canister.
    g.save()
    if (d.until) g.globalAlpha = clamp((d.until - s.time) / 30, 0.25, 1)
    shadow(g, x, y + 8, 31, 19)
    const pulse = 1 + 0.12 * Math.sin(s.time * 0.25)
    g.strokeStyle = '#ff3838'
    g.lineWidth = 2.4
    g.beginPath()
    g.ellipse(x, y + 10, 23 * pulse, 11 * pulse, 0, 0, tau)
    g.stroke()
    glow(g, x, y, 44 * pulse, '#ff2424a8')
    const h = y - 6 + wave * 2.5
    g.fillStyle = '#3b1518'
    g.strokeStyle = '#ff7b7b'
    g.lineWidth = 2
    g.beginPath()
    g.roundRect(x - 8, h - 13, 16, 26, 4)
    g.fill()
    g.stroke()
    g.fillStyle = '#ff3b2e'
    g.fillRect(x - 6, h - 5, 12, 10)
    glow(g, x, h - 15, 15, '#ff4d2ee0')
    circle(g, x, h - 15, 4.5, '#fff4cc')
    g.restore()
    return
  }
  const isCrate = (br && d.type === 1) || (!br && d.type === 4)
  const i = isCrate ? 13 : br ? [12, 13, 14][d.type] : [13, 14, 1][d.type]
  const col = isCrate
    ? '#3cffe2'
    : br
      ? ['#ffc153', '#3cffe2', '#d8a1ff'][d.type]
      : ['#3cffe2', '#ffd75f', '#6ccfff'][d.type]
  g.save()
  if (d.until) g.globalAlpha = clamp((d.until - s.time) / 30, 0.18, 1)
  shadow(g, x, y + 8, 31, 19)
  g.strokeStyle = col
  g.lineWidth = isCrate ? 2.6 : 1.7
  g.beginPath()
  g.ellipse(x, y + 10, 22, 10, 0, 0, tau)
  g.stroke()
  glow(g, x, y, isCrate ? 42 : 34, col + '80')
  if (!br && d.type === 2) {
    const h = y - 5 + wave * 2
    circle(g, x, h, 17, '#174f84', '#7bebff', 2)
    g.fillStyle = '#c2faff'
    g.beginPath()
    g.moveTo(x, h - 10)
    g.lineTo(x + 9, h - 6)
    g.quadraticCurveTo(x + 9, h + 6, x, h + 11)
    g.quadraticCurveTo(x - 9, h + 6, x - 9, h - 6)
    g.fill()
  } else asset(g, i, x, y - 5 + wave * 2, 49, 47)
  g.restore()
}

// Smooth sub-tick interpolation state for uncapped 60/120/144+ FPS motion.
const tankFX = new Map()
function getTankState(t, dt, s, alpha) {
  const tk = (t.bot ? 'b' : 'p') + t.id
  let st = tankFX.get(tk)
  if (!st) {
    st = {
      px: t.x,
      py: t.y,
      tx: t.x,
      ty: t.y,
      vx: t.x,
      vy: t.y,
      a: t.a,
      b: t.b,
      lastC: t.c ?? 0,
      recoil: 0,
      muzzle: 0,
      seenTime: s.time,
    }
    tankFX.set(tk, st)
    return st
  }
  // When simulation tick advances, shift interpolation window.
  if (s.time !== st.seenTime) {
    const jump = Math.hypot(t.x - st.tx, t.y - st.ty)
    if (jump > 2.5) {
      st.px = st.tx = st.vx = t.x
      st.py = st.ty = st.vy = t.y
    } else {
      st.px = st.vx
      st.py = st.vy
      st.tx = t.x
      st.ty = t.y
    }
    if ((t.c ?? 0) > st.lastC + 1 && !s.delay && !t.lock) {
      st.recoil = 1
      st.muzzle = 1
    }
    st.lastC = t.c ?? 0
    st.seenTime = s.time
  }
  const f = clamp(alpha, 0, 1.1)
  st.vx = st.px + (st.tx - st.px) * f
  st.vy = st.py + (st.ty - st.py) * f
  const da = Math.atan2(Math.sin(t.a - st.a), Math.cos(t.a - st.a))
  const db = Math.atan2(Math.sin(t.b - st.b), Math.cos(t.b - st.b))
  const aStep = 1 - Math.exp(-dt * (t.bot ? 13 : 24))
  const bStep = 1 - Math.exp(-dt * 18)
  st.a = Math.abs(da) < 0.002 ? t.a : st.a + da * aStep
  st.b = Math.abs(db) < 0.002 ? t.b : st.b + db * bStep
  st.recoil = Math.max(0, st.recoil - dt * 6.5)
  st.muzzle = Math.max(0, st.muzzle - dt * 10)
  return st
}

function tank(g, t, own, s, effects, dt, alpha, aim) {
  const st = getTankState(t, dt, s, alpha)
  // Show our local input before the next 30 Hz snapshot arrives. No mutation
  // of the simulation, so the same world yaw can be sent to the server.
  if (own) st.a = aim?.yaw ?? st.a
  const x = st.vx * X,
    y = st.vy * Y
  if (!inView(x, y, 160)) return st
  const enemy = t.bot || (s.mode === 2 && !own)
  const i = t.bot
    ? t.role === 'siege'
      ? 11
      : 10
    : s.mode === 2
      ? t.kind
      : own
        ? 0
        : 1
  const col = own ? '#ffcf42' : enemy ? '#ff6653' : '#67e8ff'
  const width = i === 11 ? 91 : 75

  // PUBG-style parachute airdrop during BR deployment (delay 135 -> 90).
  const dropP =
    s.mode === 2 && s.run && s.delay > 90 ? clamp((s.delay - 90) / 45, 0, 1) : 0
  const dropAlt = dropP * 240
  const sway = dropP ? Math.sin(dropP * 11 + t.id * 2) * 14 * dropP : 0

  g.save()
  g.translate(x, y)
  shadow(g, 2, 4, width * (0.56 - dropP * 0.2), width * (0.46 - dropP * 0.16))
  if (dropP > 0) {
    g.translate(sway, -dropAlt)
    const sc = 1 + dropP * 0.28
    g.scale(sc, sc)
  }
  if (t.shield) {
    glow(g, 0, 0, 44, '#55faff58')
    circle(g, 0, 0, 43, null, '#bbf9ffe5', 2)
  }
  if (t.overcharge) {
    glow(g, 0, 0, 38, '#ff772255')
  }
  if (own && !dropP) {
    g.lineCap = 'round'
    for (const [stroke, lw] of [
      ['#251905cc', 6],
      [col, 3],
    ]) {
      g.lineWidth = lw
      g.strokeStyle = stroke
      for (let j = 0; j < 4; j++) {
        const start = (j * tau) / 4 + 0.4
        g.beginPath()
        g.arc(0, 0, 40, start, start + 0.77)
        g.stroke()
      }
    }
  }
  if (t.ping > 30) {
    const phase = ((120 - t.ping) % 30) / 30
    g.save()
    g.globalAlpha = 1 - phase
    circle(g, 0, 0, 48 + phase * 58, null, '#56f4ff', 5)
    g.restore()
  }
  if (t.hidden) g.globalAlpha = 0.75
  g.save()
  g.rotate(st.b + Math.PI / 2)
  g.drawImage(hulls[i], -width / 2, -width / 2, width, width)
  g.restore()
  g.save()
  g.rotate(screenAngle(st.a) + Math.PI / 2)
  const recoil = st.recoil * st.recoil * (effects ? 7.5 : 2.5)
  if (shadowSprite)
    g.drawImage(
      shadowSprite,
      -width * 0.36 + 2,
      -width * 0.36 + 3 + recoil,
      width * 0.72,
      width * 0.72,
    )
  g.drawImage(guns[i], -width / 2, -width / 2 + recoil, width, width)
  if (!dropP && (t.lock || (own && aim?.guide !== false))) {
    const aimImg = t.lock ? aimLock : aimOwn
    if (aimImg) g.drawImage(aimImg, -4, -162)
    if (own && aim?.directional) {
      // Compact, high-contrast sight for sticks and keyboard, outside the hull.
      circle(g, 0, -146, 7, null, '#091d24bb', 3.5)
      circle(g, 0, -146, 7, null, '#ffeb9c', 1.8)
      circle(g, 0, -146, 1.7, '#fff6ca')
    }
  }
  if (st.muzzle > 0) {
    const m = st.muzzle
    const tip = -width * 0.52 + recoil
    if (effects) {
      glow(g, 0, tip - 4, 18 + m * 16, '#ff9818cc')
      g.fillStyle = `rgba(255, 198, 72, ${0.85 * m})`
      g.beginPath()
      g.moveTo(-7 * m, tip)
      g.lineTo(0, tip - 28 * m)
      g.lineTo(7 * m, tip)
      g.closePath()
      g.fill()
      g.fillStyle = `rgba(255, 253, 224, ${m})`
      g.beginPath()
      g.moveTo(-3.5 * m, tip)
      g.lineTo(0, tip - 16 * m)
      g.lineTo(3.5 * m, tip)
      g.closePath()
      g.fill()
      if (m < 0.7) {
        const puff = (0.7 - m) / 0.7
        glow(g, 0, tip - 10 - puff * 16, 8 + puff * 14, '#e6eef266')
      }
    } else {
      circle(g, 0, tip - 4, 6 + m * 4, '#fff4b8cc')
    }
  }
  g.restore()
  if (dropP > 0) {
    // Parachute rigging & canopy above descending tank.
    g.strokeStyle = '#3b3326'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(-18, -12)
    g.lineTo(-38, -56)
    g.moveTo(18, -12)
    g.lineTo(38, -56)
    g.moveTo(0, -14)
    g.lineTo(0, -56)
    g.stroke()
    g.beginPath()
    g.arc(0, -56, 39, Math.PI, tau)
    g.fillStyle = own ? '#ffdf78' : '#fff3d4'
    g.fill()
    g.beginPath()
    g.ellipse(0, -56, 16, 39, 0, Math.PI, tau)
    g.fillStyle = own ? '#f0861c' : '#e05a2b'
    g.fill()
  }
  if (!dropP && t.h <= t.max * 0.25 && effects) {
    const flicker = 0.75 + 0.25 * Math.sin(s.time * 0.9 + t.id)
    glow(g, 0, -4, 13 * flicker, '#ff6e1a7a')
    for (let j = 0; j < 3; j++) {
      const rise = (s.time + j * 9) % 27
      glow(
        g,
        Math.sin(rise / 6 + t.id) * 9,
        -12 - rise * 1.15,
        8 + rise * 0.42,
        '#1f1e24a6',
      )
    }
  }
  g.restore()
  if (!dropP && (own || !t.bot || t.h < t.max))
    bar(g, x, y + 39, t.h / t.max, col, own ? 51 : 44)
  if (!dropP && !own && !t.bot) {
    g.font = '600 15px "Be Vietnam Pro",sans-serif'
    g.lineWidth = 4
    g.strokeStyle = '#061319c9'
    g.textAlign = 'center'
    g.fillStyle = 'white'
    g.strokeText(t.name, x, y - 44, 130)
    g.fillText(t.name, x, y - 44, 130)
  }
  if (!dropP && own) {
    g.save()
    g.translate(x, y - 45)
    g.fillStyle = col
    g.strokeStyle = '#161307d9'
    g.lineWidth = 2.5
    g.beginPath()
    g.moveTo(-9, -8)
    g.lineTo(9, -8)
    g.lineTo(0, 1)
    g.closePath()
    g.stroke()
    g.fill()
    g.restore()
  }
  return st
}

function ordnance(g, s, id, effects, alpha) {
  const extra = clamp(alpha, 0, 1)
  for (let i = 0; i < s.shots.length; i++) {
    const b = s.shots[i]
    const spd = b.speed ?? (b.bot ? 0.16 : 0.36)
    const bx = (b.x + Math.cos(b.a) * spd * extra * 0.5) * X,
      by = (b.y + Math.sin(b.a) * spd * extra * 0.5) * Y - 3
    if (!inView(bx, by, 48)) continue
    g.save()
    g.translate(bx, by)
    g.rotate(screenAngle(b.a))
    const foe = b.bot || (s.mode === 2 && b.owner !== id),
      col = foe ? '#ff4015' : '#ffb317'
    const stImg = foe ? streakFoe : streakAlly
    if (stImg) g.drawImage(stImg, -36, -4)
    if (effects) glow(g, 0, 0, 15, col + 'a8')
    circle(g, 0, 0, 4.5, '#fff9c9', col, 2)
    g.restore()
  }
  for (let i = 0; i < s.fx.length; i++) {
    const f = s.fx[i]
    const x = f.x * X,
      y = f.y * Y,
      r = f.big ? 2.45 : 1
    if (!inView(x, y, 120 * r)) continue
    const p = clamp(1 - (f.life - extra) / 10, 0, 1)
    const ease = 1 - (1 - p) * (1 - p)
    const seed = f.x * 19 + f.y * 37
    g.save()
    if (effects) {
      const puffs = f.big ? (lowEnd ? 3 : 5) : 2
      g.globalAlpha = (1 - p) * (f.big ? 0.72 : 0.45)
      for (let j = 0; j < puffs; j++) {
        const ang = seed + j * 1.45
        const dist = ease * r * (10 + (j % 3) * 7)
        glow(
          g,
          x + Math.cos(ang) * dist,
          y + Math.sin(ang) * dist - p * 14 * r,
          r * (14 + ease * 18),
          '#231b1bcc',
        )
      }
      g.globalAlpha = (1 - p) * 0.85
      circle(
        g,
        x,
        y,
        r * (6 + ease * 32),
        null,
        f.big ? '#ffd77a' : '#ffbf66',
        Math.max(1, (f.big ? 5 : 2.5) * (1 - p)),
      )
      const sparks = f.big ? (lowEnd ? 6 : 10) : lowEnd ? 4 : 6
      g.lineCap = 'round'
      g.lineWidth = f.big ? 2.4 : 1.7
      for (let j = 0; j < sparks; j++) {
        const a = seed * 0.7 + (j * tau) / sparks + Math.sin(seed + j) * 0.25
        const inner = r * (3 + ease * (14 + (j % 3) * 9))
        const outer = inner + r * (10 + (j % 2) * 7) * (1 - p * 0.55)
        g.strokeStyle = j % 2 ? '#ffe994' : '#ff7b24'
        g.beginPath()
        g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner)
        g.lineTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer)
        g.stroke()
      }
    } else {
      g.globalAlpha = 1 - p
      circle(g, x, y, r * (6 + ease * 24), null, '#ffcb66', 2)
    }
    g.globalAlpha = clamp((1 - p) * 1.25, 0, 1)
    glow(g, x, y, r * (22 + ease * 20), '#ff6814e0')
    glow(g, x, y, r * (14 + ease * 10), '#ffc233f5')
    if (effects) {
      const lobes = f.big ? 7 : 5
      g.fillStyle = '#ff9824'
      g.beginPath()
      for (let j = 0; j <= lobes * 2; j++) {
        const a = seed + (j * Math.PI) / lobes + p * 0.35
        const rad =
          r *
          (j % 2 ? 7 : 15 + (f.big ? 5 : 2)) *
          (1 - p * 0.68) *
          (0.85 + 0.25 * Math.sin(seed + j * 2.1))
        if (!j) g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad)
        else g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad)
      }
      g.closePath()
      g.fill()
    }
    if (p < 0.65) {
      g.globalAlpha = (1 - p / 0.65) * 0.95
      circle(g, x, y, r * (10 - p * 11), '#fffbe6')
    }
    g.restore()
  }
}

// Check whether an enemy unit is inside the player's tight headlight cone on Night maps.
function canSeeInNight(s, me, meState, target) {
  if (!biome(s.map).night || (s.flare || 0) > 0 || !me?.h || me.scan)
    return true
  if (target.marked || (target.flash || 0) > 8) return true
  if (!meState) return false
  const dx = target.x - meState.vx,
    dy = target.y - meState.vy,
    d = Math.hypot(dx, dy)
  if (d <= 2.3) return true
  if (d > (me.blind ? 4.2 : 6.2)) return false
  const ang = Math.atan2(dy, dx)
  const diff = Math.abs(
    Math.atan2(Math.sin(ang - meState.a), Math.cos(ang - meState.a)),
  )
  return diff <= 0.42
}

// Fast half-resolution night darkness + tight directional headlight + red Super Flare illumination.
const lightCanvas = surface(360, 220)
const lightCtx = lightCanvas.getContext('2d')
function nightOverlay(g, s, me, meState) {
  const isNight = biome(s.map).night
  const isBlind = !!me?.blind
  const flare = s.flare || 0
  if (!isNight && !isBlind) return

  const lit = flare > 0 ? clamp(flare / 45, 0, 1) : 0
  const lw = lightCanvas.width,
    lh = lightCanvas.height
  const sx = lw / width,
    sy = lh / height

  // Only draw darkness veil when not fully lit by a red Super Flare.
  const darkAlpha = isNight ? 0.86 * (1 - lit) : 0.72
  if (darkAlpha > 0.02) {
    lightCtx.globalCompositeOperation = 'source-over'
    lightCtx.clearRect(0, 0, lw, lh)
    lightCtx.fillStyle = `rgba(3, 8, 18, ${darkAlpha.toFixed(3)})`
    lightCtx.fillRect(0, 0, lw, lh)

    lightCtx.globalCompositeOperation = 'destination-out'
    const cutCircle = (wx, wy, rad, alpha = 1) => {
      const cx = (ox + wx) * sx,
        cy = (oy + wy) * sy,
        rx = rad * sx
      if (cx + rx < 0 || cx - rx > lw || cy + rx < 0 || cy - rx > lh) return
      const grad = lightCtx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx)
      grad.addColorStop(0, `rgba(0,0,0,${alpha})`)
      grad.addColorStop(0.62, `rgba(0,0,0,${alpha * 0.55})`)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      lightCtx.fillStyle = grad
      lightCtx.beginPath()
      lightCtx.arc(cx, cy, rx, 0, tau)
      lightCtx.fill()
    }

    if (me?.h && meState) {
      const mx = meState.vx * X,
        my = meState.vy * Y
      // Tight personal rim around tank
      cutCircle(mx, my, (isBlind ? 1.7 : 2.15) * X, 1)
      // Focused directional headlight beam (only a short distance ahead, not the whole map!)
      const len = (isBlind ? 4.2 : 6.2) * X
      const cx = (ox + mx) * sx,
        cy = (oy + my) * sy,
        ang = screenAngle(meState.a)
      lightCtx.save()
      lightCtx.translate(cx, cy)
      lightCtx.rotate(ang)
      const beam = lightCtx.createRadialGradient(0, 0, 4, 0, 0, len * sx)
      beam.addColorStop(0, 'rgba(0,0,0,1)')
      beam.addColorStop(0.68, 'rgba(0,0,0,0.82)')
      beam.addColorStop(1, 'rgba(0,0,0,0)')
      lightCtx.fillStyle = beam
      lightCtx.beginPath()
      lightCtx.moveTo(0, 0)
      lightCtx.arc(0, 0, len * sx, -0.38, 0.38)
      lightCtx.closePath()
      lightCtx.fill()
      lightCtx.restore()
    }
    // Explosions & base emit small local light pools.
    for (let i = 0; i < s.fx.length; i++) {
      const f = s.fx[i]
      cutCircle(f.x * X, f.y * Y, (f.big ? 3.2 : 1.8) * X, f.life / 10)
    }
    if (s.base) cutCircle(s.base.x * X, s.base.y * Y, 2.4 * X, 0.7)

    g.save()
    g.setTransform(cRef.width / lw, 0, 0, cRef.height / lh, 0, 0)
    g.drawImage(lightCanvas, 0, 0)
    g.restore()

    // Subtle warm headlamp beam cone glow directly on the illuminated area.
    if (me?.h && meState && isNight) {
      const mx = meState.vx * X,
        my = meState.vy * Y,
        len = (isBlind ? 4.2 : 6.2) * X
      g.save()
      g.translate(mx, my)
      g.rotate(screenAngle(meState.a))
      g.fillStyle = `rgba(255, 245, 200, ${(0.11 * (1 - lit)).toFixed(3)})`
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, len, -0.36, 0.36)
      g.closePath()
      g.fill()
      g.restore()
    }
  }

  // Super Flare active: wash entire battlefield in dramatic pulsing red flare light + beacon!
  if (flare > 0) {
    const pulse = 0.88 + 0.12 * Math.sin(s.time * 0.35)
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = `rgba(195, 22, 22, ${(0.28 * lit * pulse).toFixed(3)})`
    g.fillRect(0, 0, cRef.width, cRef.height)
    g.restore()
    if (s.flarePos) {
      const fx = s.flarePos.x * X,
        fy = s.flarePos.y * Y,
        age = 180 - flare
      const rise = Math.min(180, age * 4.5)
      g.save()
      circle(
        g,
        fx,
        fy,
        26 + (age % 24) * 1.4,
        null,
        `rgba(255, 70, 70, ${0.75 * lit})`,
        2.2,
      )
      glow(g, fx, fy - rise, 56 * lit, '#ff2e2ee6')
      circle(g, fx, fy - rise, 6 * lit, '#fff0d6')
      g.restore()
    }
  }
}

function drawPlane(g, s) {
  const a = s.plane
  if (!a) return
  const x = a.x * X,
    y = a.y * Y
  circle(g, x, y, 34 + Math.sin(s.time * 0.2) * 4, '#ffc22a38', '#ffe497', 2)
  const px = x + (90 - a.eta) * 23
  shadow(g, px + 45, y + 80, 99, 59)
  asset(g, 15, px, y - 110, 192, 174)
  if (a.eta < 90) {
    const h = y - a.eta * 1.4
    asset(g, 13, x, h, 55, 55)
    g.strokeStyle = '#493c28'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(x - 13, h - 12)
    g.lineTo(x - 30, h - 43)
    g.lineTo(x + 30, h - 43)
    g.lineTo(x + 13, h - 12)
    g.stroke()
    g.beginPath()
    g.arc(x, h - 43, 31, Math.PI, tau)
    g.fillStyle = '#fff3d4'
    g.fill()
    g.beginPath()
    g.ellipse(x, h - 43, 13, 31, 0, Math.PI, tau)
    g.fillStyle = '#ec6b26'
    g.fill()
  }
}

function zone(g, s) {
  // Deployment planes flying overhead during initial BR parachute drop.
  if (s.run && s.delay > 90) {
    const p = (135 - s.delay) / 45
    const px = -240 + p * (BW + 600)
    for (let k = 0; k < 2; k++) {
      const py = BH * (k ? 0.68 : 0.32)
      shadow(g, px + 55, py + 95, 110, 62)
      asset(g, 15, px, py - 80, 210, 190)
    }
  }
  drawPlane(g, s)
  const zx = (s.zoneX ?? BR_CENTER.x) * X,
    zy = (s.zoneY ?? BR_CENTER.y) * Y
  const rx = s.radius * X,
    ry = s.radius * Y
  g.save()
  g.beginPath()
  g.rect(-240, -240, BW + 480, BH + 480)
  g.moveTo(zx + rx, zy)
  g.ellipse(zx, zy, rx, ry, 0, 0, tau)
  g.fillStyle = '#40165b75'
  g.fill('evenodd')
  for (const [col, lw] of [
    ['#38d2ff38', 16],
    ['#42d6ff75', 8],
    ['#b8f8ff', 3.5],
  ]) {
    g.lineWidth = lw
    g.strokeStyle = col
    g.stroke()
  }
  g.restore()
}

let lastRadarAt = 0,
  radarCtxCache = null,
  radarElCache = null
function radar(s, id, mini, now) {
  if (now - lastRadarAt < 55) return
  lastRadarAt = now
  if (radarElCache !== mini) {
    radarElCache = mini
    radarCtxCache = mini.getContext('2d')
  }
  const g = radarCtxCache
  const targetW = mini.clientWidth
    ? Math.min(
        lowEnd ? 180 : 280,
        Math.ceil(mini.clientWidth * (lowEnd ? 1.25 : 1.5)),
      )
    : mini.width
  const targetH = Math.round((targetW * ARENA_H) / ARENA_W)
  if (targetW > 0 && (mini.width !== targetW || mini.height !== targetH)) {
    mini.width = targetW
    mini.height = targetH
  }
  const z = mini.width / ARENA_W
  g.setTransform(z, 0, 0, z, 0, 0)
  g.drawImage(miniBg, 0, 0, ARENA_W, ARENA_H)
  g.fillStyle = '#081a268f'
  g.fillRect(0, 0, ARENA_W, ARENA_H)
  g.fillStyle = '#f2b967a6'
  for (const wall of s.walls)
    if (wall.t === 'brick') g.fillRect(wall.x, wall.y, 1, 1)
  const zx = s.zoneX ?? BR_CENTER.x,
    zy = s.zoneY ?? BR_CENTER.y
  circle(g, zx, zy, s.radius, null, '#96fff9', 0.45)
  if (s.targetX != null && s.radius > 4) {
    g.save()
    g.setLineDash([0.9, 0.9])
    circle(
      g,
      s.targetX,
      s.targetY,
      Math.max(3.5, s.radius * 0.45),
      null,
      '#ffffff66',
      0.3,
    )
    g.restore()
  }
  for (let i = 0; i < s.drops.length; i++) {
    const d = s.drops[i]
    if (d.type === 1) circle(g, d.x, d.y, 0.85, '#3cffe2', '#ffffff', 0.2)
  }
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i]
    if (p.h)
      circle(
        g,
        p.x,
        p.y,
        p.id === id ? 1.3 : 0.95,
        p.id === id ? '#ffe559' : '#ff593f',
        p.id === id ? 'white' : '#701939',
        0.3,
      )
  }
  if (s.plane) circle(g, s.plane.x, s.plane.y, 1.1, '#4efbff', '#ffffff', 0.22)
}

const bg = surface(1, 1),
  miniBg = surface(lowEnd ? 182 : 234, lowEnd ? 119 : 153)
const margin = 136
let key,
  ox = 0,
  oy = 0,
  camX = null,
  camY = null,
  width = W,
  height = H,
  marks = [],
  scorch = [],
  last = 0,
  lastNow = 0,
  tickAt = 0,
  cRef = null,
  fieldCtx = null
const positions = new Map()

function trail(g, s) {
  if (s.time < last || (s.delay && !s.warmup)) {
    marks = []
    scorch = []
    positions.clear()
  }
  for (let i = 0; i < s.fx.length; i++) {
    const f = s.fx[i]
    if (f.big && f.life === 10) {
      const sx = f.x * X,
        sy = f.y * Y
      if (
        !scorch.some(
          (m) => Math.hypot(m.x - sx, m.y - sy) < 12 && s.time - m.at < 8,
        )
      ) {
        scorch.push({ x: sx, y: sy, at: s.time })
        if (scorch.length > (lowEnd ? 12 : 24)) scorch.shift()
      }
    }
  }
  let sw = 0
  for (let i = 0; i < scorch.length; i++)
    if (s.time - scorch[i].at < 540) scorch[sw++] = scorch[i]
  scorch.length = sw
  for (let i = 0; i < scorch.length; i++) {
    const m = scorch[i]
    if (!inView(m.x, m.y, 50)) continue
    g.save()
    g.globalAlpha = 0.55 * (1 - (s.time - m.at) / 540)
    glow(g, m.x, m.y, 38, '#120d0be0')
    glow(g, m.x, m.y, 19, '#1f1611d0')
    g.restore()
  }
  const addMark = (p) => {
    if (!p.h) return
    const x = p.x * X,
      y = p.y * Y,
      prev = positions.get((p.bot ? 'b' : 'p') + p.id)
    if (prev && Math.hypot(prev.x - x, prev.y - y) < 8) return
    positions.set((p.bot ? 'b' : 'p') + p.id, { x, y })
    marks.push({ x, y, a: p.b, at: s.time })
  }
  for (let i = 0; i < s.players.length; i++) addMark(s.players[i])
  for (let i = 0; i < s.bots.length; i++) addMark(s.bots[i])
  const maxMarks = lowEnd ? 110 : 220
  let w = 0
  for (let i = 0; i < marks.length; i++)
    if (s.time - marks[i].at < 60) marks[w++] = marks[i]
  marks.length = w
  if (marks.length > maxMarks) marks.splice(0, marks.length - maxMarks)
  for (let i = 0; i < marks.length; i++) {
    const p = marks[i]
    if (!inView(p.x, p.y, 32)) continue
    g.save()
    g.translate(p.x, p.y)
    g.rotate(p.a)
    g.globalAlpha = 0.28 * (1 - (s.time - p.at) / 60)
    g.fillStyle = '#352210'
    g.fillRect(-19, -21, 4, 10)
    g.fillRect(-19, 11, 4, 10)
    g.restore()
  }
}

export function draw(c, s, id, effects, zoom = 100, aim) {
  const now = performance.now()
  const dt = lastNow ? clamp((now - lastNow) / 1000, 0.001, 0.1) : 1 / 60
  lastNow = now
  if (s.time !== last) {
    if (s.time < last) {
      tankFX.clear()
      marks = []
      scorch = []
      positions.clear()
      camX = camY = null
    }
    tickAt = now
    last = s.time
  }
  const alpha = clamp((now - tickAt) / (1000 / 30), 0, 1.1)

  const br = s.mode === 2 && (s.run || s.end),
    w = br ? BW : W,
    h = br ? BH : H
  const viewW = c.clientWidth,
    viewH = c.clientHeight
  if (!viewW || !viewH) return
  const compact = viewH < 520
  const scale =
    (Math.max(viewW / (compact ? 840 : 960), viewH / (compact ? 455 : 535)) *
      clamp(zoom, 75, 160)) /
    100
  if (!scale) return
  width = viewW / scale
  height = viewH / scale
  const maxDpr = lowEnd || !effects ? 1.25 : 2
  const maxW = lowEnd ? 1280 : 2200
  const maxH = lowEnd ? 800 : 1500
  const ratio = Math.min(
    maxDpr,
    window.devicePixelRatio || 1,
    maxW / viewW,
    maxH / viewH,
  )
  const cw = Math.ceil(viewW * ratio),
    ch = Math.ceil(viewH * ratio)
  if (c.width !== cw || c.height !== ch) {
    c.width = cw
    c.height = ch
  }
  if (cRef !== c) {
    cRef = c
    fieldCtx = c.getContext('2d', { alpha: false })
  }

  let targetOx = (width - w) / 2,
    targetOy = (height - h) / 2
  const me = s.players.find((p) => p.id === id)
  if (me) {
    const focus = me?.h ? me : s.players.find((p) => p.h) || me
    if (focus) {
      const fst = tankFX.get('p' + focus.id)
      const fx = fst ? fst.vx : focus.x,
        fy = fst ? fst.vy : focus.y
      targetOx =
        width > w + 200
          ? (width - w) / 2
          : clamp(width / 2 - fx * X, width - w - 100, 100)
      targetOy =
        height > h + 105
          ? (height - h) / 2
          : clamp(height / 2 - fy * Y, height - h - 52, 53)
    }
  }
  if (camX === null) {
    camX = targetOx
    camY = targetOy
  } else {
    const cs = 1 - Math.exp(-dt * 18)
    camX += (targetOx - camX) * cs
    camY += (targetOy - camY) * cs
  }
  ox = camX
  oy = camY

  const k = [s.map, s.mode, br ? 'br' : 'std', s.seed || ''].join('|')
  if (k !== key) {
    key = k
    marks = []
    scorch = []
    positions.clear()
    tankFX.clear()
    camX = targetOx
    camY = targetOy
    ox = camX
    oy = camY
    bg.width = w + margin * 2
    bg.height = h + margin * 2
    const ctx = bg.getContext('2d')
    ctx.translate(margin, margin)
    ground(ctx, s, w, h)
    if (br) {
      miniBg
        .getContext('2d')
        .drawImage(bg, margin, margin, w, h, 0, 0, miniBg.width, miniBg.height)
      lastRadarAt = 0
    }
  }

  const g = fieldCtx
  const shake =
    effects && s.fx.some((f) => f.big && f.life >= 7)
      ? Math.random() * 6 - 3
      : 0
  g.setTransform(c.width / width, 0, 0, c.height / height, 0, 0)
  g.fillStyle = '#051013'
  g.fillRect(0, 0, width, height)
  g.translate(ox + shake, oy)
  g.drawImage(bg, -margin, -margin)
  if (effects) trail(g, s)
  structures(g, s)
  for (let i = 0; i < s.drops.length; i++) pickup(g, s.drops[i], s, br)
  if (s.warmup)
    for (const target of s.targets) {
      const x = target.x * X,
        y = target.y * Y
      const hit = target.hit
      shadow(g, x, y + 9, 32, 19)
      if (hit) glow(g, x, y, 47, '#ffe259bf')
      circle(g, x, y, 24, '#263943', '#0d2128', 3)
      circle(g, x, y - 3, 22, hit ? '#f9c63e' : '#d2462f', '#fff4cc', 3)
      circle(g, x, y - 3, 13, '#fff8dd')
      circle(g, x, y - 3, 7, hit ? '#ffbd32' : '#db3728')
    }
  let meState = null
  // Update own tank first so headlight position/angle is exact when culling night enemies.
  if (me?.h) meState = tank(g, me, true, s, effects, dt, alpha, aim)
  for (let i = 0; i < s.bots.length; i++) {
    const b = s.bots[i]
    if (b.h && canSeeInNight(s, me, meState, b))
      tank(g, b, false, s, effects, dt, alpha)
  }
  for (let i = 0; i < s.players.length; i++) {
    const t = s.players[i]
    if (!t.h || t.id === id) continue
    const isEnemy = s.mode === 2
    if (!isEnemy || canSeeInNight(s, me, meState, t))
      tank(g, t, false, s, effects, dt, alpha)
  }
  ordnance(g, s, id, effects, alpha)
  nightOverlay(g, s, me, meState)
  if (!br && s.plane) drawPlane(g, s)
  if (!br) {
    // Project visible contacts onto the actual edge even on ultrawide screens.
    const drawEdge = (p) => {
      if (!p.h || p.id === id || (p.bot && !canSeeInNight(s, me, meState, p)))
        return
      const x = ox + p.x * X - width / 2,
        y = oy + p.y * Y - height / 2
      const extent = Math.max(
        Math.abs(x) / (width / 2),
        Math.abs(y) / (height / 2),
      )
      if (extent <= 1) return
      const scale = Math.max(
        Math.abs(x) / (width / 2 - 17),
        Math.abs(y) / (height / 2 - 17),
      )
      g.save()
      g.translate(width / 2 + x / scale - ox, height / 2 + y / scale - oy)
      if (p.ping > 30) circle(g, 0, 0, 15, '#053341', '#69fcff', 3)
      g.rotate(Math.atan2(y, x))
      g.beginPath()
      g.moveTo(10, 0)
      g.lineTo(-7, -9)
      g.lineTo(-3, 0)
      g.lineTo(-7, 9)
      g.closePath()
      g.strokeStyle = '#081921c7'
      g.lineWidth = 3
      g.stroke()
      g.fillStyle = p.bot ? '#ff6447' : p === s.base ? '#7ce2ff' : '#5bffdc'
      g.fill()
      g.restore()
    }
    for (const bot of s.bots) drawEdge(bot)
    for (const player of s.players) drawEdge(player)
    if (s.base) drawEdge(s.base)
  }
  if (br) {
    zone(g, s)
    const mini = document.getElementById('radar')
    if (mini) radar(s, id, mini, now)
  }
}

// Recompute against the displayed hull and camera, even if the pointer
// stays still while driving. Ignore tiny movements directly over the pivot.
export function direction(p, point) {
  const st = tankFX.get('p' + p.id)
  const dx = point.x * width - ox - (st?.vx ?? p.x) * X
  const dy = point.y * height - oy - (st?.vy ?? p.y) * Y
  return dx * dx + dy * dy < 18 * 18 ? null : Math.atan2(dy, dx)
}
