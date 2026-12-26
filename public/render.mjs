import { landscape, fleet } from './royale.mjs'
import { terrain } from './core.mjs'

const load = (name) => {
  const i = new Image()
  i.src = '/' + name + '.webp'
  return i
}
const grounds = ['pine', 'mesa', 'ice'].map(load),
  armor = load('vehicles'),
  props = load('objects')
const tau = Math.PI * 2,
  X = 64,
  Y = 56,
  W = 21 * X,
  H = 13 * Y
const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
const surface = (w, h) => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
const hulls = [],
  guns = []
// Keep gun pivot and track origin independent. The turret overlaps the hatch, not the treads.
function prepareUnits() {
  const u = armor.width / 4,
    v = armor.height / 3
  for (let i = 0; i < 12; i++) {
    const hull = surface(220, 220),
      gun = surface(220, 220),
      g = hull.getContext('2d'),
      a = gun.getContext('2d')
    const draw = (ctx) =>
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
    const half = [39, 46, 40, 43, 40, 32, 42, 38, 37, 38, 40, 39][i]
    for (const ctx of [g, a]) {
      ctx.translate(110, 110)
      ctx.imageSmoothingQuality = 'high'
    }
    g.save()
    g.beginPath()
    g.rect(-108, -74, 216, 181)
    g.clip()
    draw(g)
    g.restore()
    g.fillStyle = '#242733'
    g.beginPath()
    g.roundRect(-12, -74, 24, 33, 4)
    g.fill()
    g.fillStyle = '#13191e'
    g.beginPath()
    g.ellipse(0, -4, half - 1, 44, 0, 0, tau)
    g.fill()
    a.save()
    a.beginPath()
    a.rect(-14, -110, 28, 69)
    a.roundRect(-half, -52, half * 2, 94, i === 3 || i === 8 ? 37 : 20)
    a.clip()
    draw(a)
    a.restore()
    hulls.push(hull)
    guns.push(gun)
  }
}
export const ready = Promise.all(
  [props, armor, ...grounds].map((i) => i.decode()),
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
function glow(g, x, y, r, color) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, color)
  grad.addColorStop(1, color.slice(0, 7) + '00')
  g.fillStyle = grad
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function shadow(g, x, y, w, h) {
  g.save()
  g.translate(x + 5, y + 6)
  g.scale(w, h)
  const gradient = g.createRadialGradient(0, 0, 0.1, 0, 0, 1)
  gradient.addColorStop(0, '#171516ba')
  gradient.addColorStop(0.7, '#1714175a')
  gradient.addColorStop(1, '#14131200')
  g.fillStyle = gradient
  g.fillRect(-1, -1, 2, 2)
  g.restore()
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
// Follow only exposed cell edges. Each curved shoreline encloses a whole lake.
function lakes(g, s) {
  const cells = s.walls.filter((w) => w.t === 'water'),
    ice = s.map === 2
  if (!cells.length) return
  const outline = new Path2D(),
    edges = new Map(),
    rim = []
  const has = (x, y) => cells.some((c) => c.x === x && c.y === y)
  for (const { x, y } of cells) {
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
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  while (edges.size) {
    const start = edges.keys().next().value
    let id = start,
      previous = null
    const ring = []
    while (edges.has(id)) {
      const choices = edges.get(id)
      // Diagonally touching pools share a vertex. Follow the clockwise bank.
      const right = { 1: 64, 64: -1, '-1': -64, '-64': 1 }[id - previous]
      const index = choices.findIndex((v) => v - id === right)
      const next = choices.splice(Math.max(0, index), 1)[0]
      const x = (id % 64) * X,
        y = Math.floor(id / 64) * Y
      const p = [x + 4 * Math.sin(id * 9), y + 4 * Math.cos(id * 11)]
      const q = mid(p, [(next % 64) * X, Math.floor(next / 64) * Y])
      ring.push(p, q)
      if ((id + next) % 5 === 1 || id % 3 === 0) rim.push(q)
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
  const water = g.createLinearGradient(0, 0, 270, 720)
  water.addColorStop(0, ice ? '#284977' : '#15636b')
  water.addColorStop(0.55, ice ? '#3887b8' : '#107075')
  water.addColorStop(1, ice ? '#589fc7' : '#248c83')
  for (const [col, width] of [
    [ice ? '#6f829c50' : '#51372050', 22],
    [ice ? '#e3f3ff' : '#857341', 14],
    [ice ? '#b9e1fc' : '#c7ac72', 9],
    ['#dffdf2', 4],
  ]) {
    g.strokeStyle = col
    g.lineWidth = width
    g.stroke(outline)
  }
  g.fillStyle = water
  g.fill(outline)
  g.save()
  g.clip(outline)
  for (const width of [72, 44, 27, 13, 5]) {
    g.lineWidth = width
    g.strokeStyle = ice ? '#a7f7ff30' : '#8bffde30'
    g.stroke(outline)
  }
  for (const { x, y } of cells) {
    for (let j = 0; j < 19; j++) {
      const a = x * X + ((j * 29 + y * 17) % 64),
        b = y * Y + ((j * 17 + x * 13) % 56)
      g.strokeStyle = j % 3 ? '#ddffff42' : '#002e5033'
      g.lineWidth = j % 4 === 0 ? 2.2 : 1
      g.beginPath()
      g.moveTo(a, b)
      g.bezierCurveTo(a + 6, b - 2, a + 10, b + 2, a + 15, b)
      g.stroke()
    }
    if (!ice && !has(x, y + 1)) {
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
  for (const [x, y] of rim) {
    const size = 20 + Math.sin(y + x) * 9
    asset(g, ice ? 11 : 5, x, y, size, size * 0.86, 0.13 * x)
    if (!ice) asset(g, 4, x - 10, y + 4, size * 0.7)
  }
}
function prop(g, w, m) {
  if (w.t === 'water') return
  const x = w.x * X + 32,
    y = w.y * Y + 28
  const noise = Math.sin(x * 11 + y * 17)
  if (w.t === 'rock' || w.t === 'tree') {
    const tree = w.t === 'tree',
      size = tree ? 110 + noise * 10 : 87 + noise * 6
    shadow(g, x + 5, y + 6, size * 0.55, size * 0.36)
    asset(
      g,
      tree ? (m === 2 ? 10 : noise < 0 ? 6 : 7) : [5, 9, 11][m],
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
      [4, 8, 10][m],
      x + a + seed * 6,
      y + d - 5 + seed * 3,
      w,
      w * 0.87,
      Math.sin(a + seed * 5) * 0.44,
    )
  }
}
function ground(g, s, w, h) {
  const m = s.map
  const edgeX = w > W ? 104 : 49,
    edgeY = h > H ? 120 : 59
  // Extend the illustrated treeline into the letterbox on wide screens.
  for (const dx of [-1, 0, 1])
    for (const dy of [-1, 0, 1]) {
      g.save()
      g.translate(
        dx > 0 ? 2 * (w + edgeX) : dx < 0 ? -2 * edgeX : 0,
        dy > 0 ? 2 * (h + edgeY) : dy < 0 ? -2 * edgeY : 0,
      )
      g.scale(dx ? -1 : 1, dy ? -1 : 1)
      g.drawImage(grounds[m], -edgeX, -edgeY, w + edgeX * 2, h + edgeY * 2)
      g.restore()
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
    tint.addColorStop(0.33, '#0510136b')
    tint.addColorStop(1, '#051013')
    g.fillStyle = tint
    g.fillRect(-margin, -margin, w + margin * 2, h + margin * 2)
  }
  lakes(g, s)
  for (const wall of s.walls) if (wall.t !== 'brick') prop(g, wall, m)
  for (const b of s.bushes || []) bush(g, b, m)
}
function structures(g, s) {
  for (const w of s.walls) if (w.t === 'brick') prop(g, w, s.map)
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
  g.fillRect(x - width / 2, y, width * f, 4)
}
export function preview(canvas, map, mode) {
  const n = mode === 2 ? 2 : 1
  const s = {
    map,
    ...(mode === 2
      ? landscape(map)
      : { walls: terrain(map, mode), base: mode ? null : { h: 8 } }),
  }
  canvas.width = 504
  canvas.height = 278
  const ctx = canvas.getContext('2d')
  ctx.scale(504 / (W * n), 278 / (H * n))
  ground(ctx, s, W * n, H * n)
  structures(ctx, s)
}
function pickup(g, d, s, br) {
  const x = d.x * X,
    y = d.y * Y
  const i = br ? [12, 13, 14][d.type] : [13, 14, 1][d.type]
  const col = br
    ? ['#ffc153', '#3cffe2', '#d8a1ff'][d.type]
    : ['#3cffe2', '#ffd75f', '#6ccfff'][d.type]
  const wave = Math.sin(s.time * 0.105 + d.x)
  g.save()
  if (d.until) g.globalAlpha = clamp((d.until - s.time) / 30, 0.18, 1)
  shadow(g, x, y + 8, 31, 19)
  g.strokeStyle = col
  g.lineWidth = 1.7
  g.beginPath()
  g.ellipse(x, y + 10, 22, 10, 0, 0, tau)
  g.stroke()
  glow(g, x, y, 34, col + '80')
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
function tank(g, t, own, s, effects) {
  const x = t.x * X,
    y = t.y * Y,
    enemy = t.bot || (s.mode === 2 && !own)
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
  const fire =
    t.c ===
    (s.mode === 2
      ? Math.round(fleet[i].reload * (t.haste ? 0.71 : 1) * (t.jam ? 1.5 : 1))
      : t.rapid
        ? 4
        : 10 - t.rate)
  g.save()
  g.translate(x, y)
  shadow(g, 2, 4, width * 0.56, width * 0.46)
  if (t.shield) {
    const aura = g.createRadialGradient(0, 0, 15, 0, 0, 43)
    aura.addColorStop(0, '#55faff00')
    aura.addColorStop(0.8, '#64edff38')
    aura.addColorStop(1, '#62edff90')
    circle(g, 0, 0, 43, aura, '#bbf9ffe5', 1.8)
  }
  if (own) {
    g.lineWidth = 3
    g.strokeStyle = col
    g.shadowColor = '#251905'
    g.shadowBlur = 5
    for (let j = 0; j < 4; j++) {
      const start = (j * tau) / 4 + 0.4
      g.beginPath()
      g.arc(0, 0, 40, start, start + 0.77)
      g.stroke()
    }
    g.shadowBlur = 0
  }
  if (t.hidden) g.globalAlpha = 0.75
  g.save()
  g.rotate(t.b + Math.PI / 2)
  g.drawImage(hulls[i], -width / 2, -width / 2, width, width)
  g.restore()
  g.save()
  g.rotate(t.a + Math.PI / 2)
  const recoil = effects && fire ? 3 : 0
  g.drawImage(guns[i], -width / 2, -width * 0.58 + recoil, width, width * 1.12)
  if (t.lock || own) {
    const col = t.lock ? '#ff522a' : '#fff9d9'
    const grad = g.createLinearGradient(0, -45, 0, -158)
    grad.addColorStop(0, col + 'ea')
    grad.addColorStop(1, col + '00')
    g.strokeStyle = grad
    g.lineWidth = t.lock ? 3 : 2
    g.setLineDash(t.lock ? [] : [5, 7])
    g.beginPath()
    g.moveTo(0, -48)
    g.lineTo(0, -158)
    g.stroke()
    g.setLineDash([])
  }
  if (effects && fire) {
    glow(g, 0, -45, 23, '#ffb01ada')
    glow(g, 0, -45, 9, '#fffccbff')
  }
  g.restore()
  if (t.h <= t.max * 0.25 && effects) {
    for (let j = 0; j < 3; j++) {
      const rise = (s.time + j * 9) % 27
      glow(g, Math.sin(rise / 6) * 8, -16 - rise, 7 + rise * 0.35, '#21202697')
    }
  }
  g.restore()
  if (own || !t.bot || t.h < t.max)
    bar(g, x, y + 39, t.h / t.max, col, own ? 51 : 44)
  if (!own && !t.bot) {
    g.font = '600 15px "Be Vietnam Pro",sans-serif'
    g.lineWidth = 4
    g.strokeStyle = '#061319c9'
    g.textAlign = 'center'
    g.fillStyle = 'white'
    g.strokeText(t.name, x, y - 44, 130)
    g.fillText(t.name, x, y - 44, 130)
  }
  if (own) {
    g.save()
    g.translate(x, y - 45)
    g.shadowBlur = 4
    g.shadowColor = '#161307'
    g.fillStyle = col
    g.beginPath()
    g.moveTo(-9, -8)
    g.lineTo(9, -8)
    g.lineTo(0, 1)
    g.closePath()
    g.fill()
    g.restore()
  }
}
function ordnance(g, s, id, effects) {
  for (const b of s.shots) {
    g.save()
    g.translate(b.x * X, b.y * Y - 3)
    g.rotate(b.a)
    const foe = b.bot || (s.mode === 2 && b.owner !== id),
      col = foe ? '#ff4015' : '#ffb317'
    const streak = g.createLinearGradient(-29, 0, 0, 0)
    streak.addColorStop(0, col + '00')
    streak.addColorStop(1, col)
    g.fillStyle = streak
    g.fillRect(-29, -3, 29, 6)
    if (effects) glow(g, 0, 0, 15, col + 'a8')
    circle(g, 0, 0, 4.5, '#fff9c9', col, 2)
    g.restore()
  }
  for (const f of s.fx) {
    const x = f.x * X,
      y = f.y * Y,
      r = f.big ? 2.6 : 1
    g.save()
    g.globalAlpha = f.life / 10
    if (effects) {
      glow(g, x, y, r * 36, '#ff7514fa')
      circle(g, x, y, (11 - f.life) * r * 2.5, null, '#ffcc77', 1.5)
      for (let j = 0; j < 10; j++) {
        const d = (11 - f.life) * r * (1 + (j % 4))
        const a = j * 13.25
        circle(
          g,
          x + Math.cos(a) * d,
          y + Math.sin(a) * d,
          1.6 + (j % 3),
          j % 2 ? '#ffc05d' : '#663423',
        )
      }
    }
    glow(g, x, y, r * 18, '#ffcb38ff')
    circle(g, x, y, r * f.life * 0.56, '#fffae0')
    g.restore()
  }
}
function zone(g, s) {
  const a = s.plane
  if (a) {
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
  g.save()
  const rx = s.radius * X,
    ry = s.radius * Y
  g.beginPath()
  g.rect(-200, -200, W * 2 + 400, H * 2 + 400)
  g.moveTo(W + rx, H)
  g.ellipse(W, H, rx, ry, 0, 0, tau)
  g.fillStyle = '#40165b75'
  g.fill('evenodd')
  g.shadowColor = '#42d6ff'
  g.shadowBlur = 14
  g.lineWidth = 4
  g.strokeStyle = '#a5f6ff'
  g.stroke()
  g.restore()
}
function radar(g, s, id, width) {
  const z = width / 42
  g.setTransform(z, 0, 0, z, 0, 0)
  g.drawImage(bg, margin, margin, W * 2, H * 2, 0, 0, 42, 26)
  g.fillStyle = '#081a26a6'
  g.fillRect(0, 0, 42, 26)
  circle(g, 21, 13, s.radius, null, '#96fff9', 0.4)
  for (const p of s.players)
    if (p.h)
      circle(
        g,
        p.x,
        p.y,
        p.id === id ? 1.15 : 0.88,
        p.id === id ? '#ffe559' : '#ff593f',
        p.id === id ? 'white' : '#701939',
        0.28,
      )
  if (s.plane) circle(g, s.plane.x, s.plane.y, 1, '#4efbff', '#ffffff', 0.2)
}
const bg = surface(1, 1)
const margin = 136
let key,
  ox,
  oy,
  width,
  height,
  marks = [],
  last = 0
const positions = new Map()
function trail(g, s) {
  if (s.time < last || s.delay) {
    marks = []
    positions.clear()
  }
  last = s.time
  for (const p of [...s.players, ...s.bots]) {
    if (!p.h) continue
    const x = p.x * X,
      y = p.y * Y,
      prev = positions.get(p.id)
    if (prev && Math.hypot(prev.x - x, prev.y - y) < 8) continue
    positions.set(p.id, { x, y })
    marks.push({ x, y, a: p.b, at: s.time })
  }
  marks = marks.filter((p) => s.time - p.at < 60)
  for (const p of marks) {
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
export function draw(c, s, id, effects) {
  const br = s.mode === 2,
    w = br ? W * 2 : W,
    h = br ? H * 2 : H
  const viewW = c.clientWidth,
    viewH = c.clientHeight
  const portrait = viewH > viewW * 1.05
  const scale = br
    ? Math.max(viewW / 1340, viewH / 1000)
    : portrait
      ? Math.min(viewW / 730, viewH / (H + 116))
      : Math.min(viewW / (W + 100), viewH / (H + 116))
  if (!scale) return
  width = viewW / scale
  height = viewH / scale
  const ratio = Math.min(
    2,
    window.devicePixelRatio || 1,
    2200 / viewW,
    1500 / viewH,
  )
  const cw = Math.ceil(viewW * ratio),
    ch = Math.ceil(viewH * ratio)
  if (c.width !== cw || c.height !== ch) {
    c.width = cw
    c.height = ch
  }
  ox = (width - w) / 2
  oy = (height - h) / 2
  const me = s.players.find((p) => p.id === id)
  if (br || portrait) {
    const focus = me.h ? me : s.players.find((p) => p.h) || me
    ox = clamp(width / 2 - focus.x * X, width - w - 72, 72)
    if (br) oy = clamp(height / 2 - focus.y * Y, height - h - 65, 65)
  }
  const k = [s.map, s.mode].join()
  if (k !== key) {
    key = k
    marks = []
    positions.clear()
    bg.width = w + margin * 2
    bg.height = h + margin * 2
    const ctx = bg.getContext('2d')
    ctx.translate(margin, margin)
    ground(ctx, s, w, h)
  }
  const g = c.getContext('2d')
  const shake =
    effects && s.fx.some((f) => f.big && f.life >= 7)
      ? Math.random() * 6 - 3
      : 0
  g.setTransform(c.width / width, 0, 0, c.height / height, 0, 0)
  g.clearRect(0, 0, width, height)
  g.translate(ox + shake, oy)
  g.drawImage(bg, -margin, -margin)
  if (effects) trail(g, s)
  structures(g, s)
  for (const d of s.drops) pickup(g, d, s, br)
  for (const t of [...s.bots, ...s.players])
    if (t.h) tank(g, t, t.id === id, s, effects)
  ordnance(g, s, id, effects)
  if (!br && portrait) {
    // Off-screen allies, enemies and the base remain locatable in portrait.
    for (const p of [...s.bots, ...s.players, ...(s.base ? [s.base] : [])]) {
      if (!p.h || p.id === id) continue
      const x = ox + p.x * X
      if (x >= 0 && x <= width) continue
      const edge = (x < 0 ? 18 : width - 18) - ox,
        y = p.y * Y
      g.save()
      g.translate(edge, y)
      if (x < 0) g.scale(-1, 1)
      g.beginPath()
      g.moveTo(9, 0)
      g.lineTo(-8, -10)
      g.lineTo(-8, 10)
      g.closePath()
      g.strokeStyle = '#0a141ac7'
      g.lineWidth = 4
      g.stroke()
      g.fillStyle = p.bot ? '#ff6447' : '#6af8ff'
      g.fill()
      g.restore()
    }
  }
  if (br) {
    zone(g, s)
    const mini = document.getElementById('radar')
    radar(mini.getContext('2d'), s, id, mini.width)
  }
}
export function direction(c, p, e) {
  const r = c.getBoundingClientRect()
  return Math.atan2(
    (((e.clientY - r.top) * height) / r.height - oy) / Y - p.y,
    (((e.clientX - r.left) * width) / r.width - ox) / X - p.x,
  )
}
