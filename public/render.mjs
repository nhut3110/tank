import { landscape, colors as paint } from './royale.mjs'
import { terrain } from './core.mjs'
const atlas = new Image(),
  armor = new Image()
atlas.src = '/terrain.webp'
armor.src = '/armor.webp'
export const ready = Promise.all([atlas.decode(), armor.decode()])
const pi = Math.PI,
  X = 64,
  Y = 56,
  W = X * 21,
  H = Y * 13
const colors = [
  ['#66a44e', '#437b49', '#95bd59', '#c69962', '#d7b272', '#24513b'],
  ['#d9834e', '#bd6744', '#fba65b', '#e49959', '#f4b967', '#874139'],
  ['#b5ddee', '#94bedf', '#e5faff', '#85aed5', '#c8e0ef', '#557899'],
]
const rect = (g, col, x, y, w, h) => {
  g.fillStyle = col
  g.fillRect(Math.floor(x), Math.floor(y), w, h)
}
const sprite = (g, i, x, y, w, h) => {
  const u = atlas.width / 4,
    v = atlas.height / 4
  g.drawImage(
    atlas,
    (i % 4) * u,
    Math.floor(i / 4) * v,
    u,
    v,
    Math.round(x - w / 2),
    Math.round(y - h),
    w,
    h,
  )
}
function shadow(g, x, y, w, h) {
  g.fillStyle = '#0c152d4a'
  g.beginPath()
  g.ellipse(x + 3, y, w, h, 0, 0, pi * 2)
  g.fill()
}
function ground(g, s, ox, oy, W = 1344, H = 728) {
  const m = s.map,
    p = colors[m]
  let seed = 82713 + m
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  rect(g, p[5], -ox, -oy, W + ox * 2 + 1, H + oy * 2 + 1)
  // Stagger several layers of foreground foliage around the playfield.
  for (let y = -oy + 40; y < H + oy + 160; y += 55)
    for (let x = -ox - 55; x < W + ox + 100; x += 68) {
      if (y > 130 && y < H && x > 75 && x < W - 75) continue
      let h = 90 + rand() * 74
      sprite(
        g,
        4 * m + (rand() < 0.48 ? 0 : rand() < 0.7 ? 1 : 2),
        x + rand() * 52,
        y + rand() * 26,
        h,
        h,
      )
    }
  rect(g, '#112136', -9, -9, W + 18, H + 18)
  for (let x = 0; x < W; x += X)
    for (let y of [-7, H]) rect(g, '#677273', x, y, X - 3, 6)
  for (let y = 0; y < H; y += Y)
    for (let x of [-7, W]) rect(g, '#646e70', x, y, 6, Y - 3)
  const road = (x, y) =>
    Math.min(
      Math.abs(x - W / 2 + 19 * Math.sin(y / 81)) - 55,
      Math.abs(y - 209 + 16 * Math.sin(x / 78 + m)) - 45,
      Math.abs(y - 478 + 19 * Math.sin(x / 91)) - 43,
      Math.abs(Math.abs(x - W / 2) - 435 + 30 * Math.sin(y / 107)) - 42,
    )
  for (let y = 0; y < H; y += 4)
    for (let x = 0; x < W; x += 4) {
      const n =
        Math.sin(x / 26 + Math.sin(y / 25)) +
        Math.cos(y / 17 + x / 28) +
        Math.cos(x / 44 - y / 54) +
        rand() * 1.75
      const r = road(x, y) + n * 4
      const idx = r < 0 ? (n < 0.4 ? 3 : 4) : n < -0.65 ? 1 : n > 2.6 ? 2 : 0
      rect(g, p[idx], x, y, 4, 4)
    }
  for (let i = 0; i < W * 4; i++) {
    const x = rand() * W,
      y = rand() * H,
      u = rand(),
      d = road(x, y)
    rect(
      g,
      u < 0.5 ? '#132f4920' : '#fff6bd38',
      x,
      y,
      3 + Math.floor(rand() * 8),
      3,
    )
    if (d > 2 && i % 6 === 0) {
      for (let j = 0; j < 3; j++) {
        let a = x + j * 5,
          b = y + rand() * 5
        rect(g, p[1], a, b, 4, 6)
        rect(g, p[2], a + 2, b - 4, 3, 6)
      }
      if (i % 24 === 0) rect(g, '#fff4a2', x + 3, y - 3, 5, 4)
    }
    if (d < -8 && i % 13 === 0) {
      rect(g, '#362d3238', x, y, 11, 6)
      rect(g, '#fff2c862', x, y, 8, 3)
    }
  }
  for (let i = 0; i < 160; i++) {
    let x = rand() * W,
      y = rand() * H
    if (road(x, y) < 15 || x < 20 || x > W - 20) continue
    sprite(g, 4 * m + 3, x, y, 16 + rand() * 29, 18 + rand() * 20)
  }
  for (let i = 0; i < 3; i++) {
    g.save()
    g.translate([190, 620, 1090][i], i === 1 ? 452 : 200)
    g.rotate(i === 1 ? 0.16 : -0.12)
    for (let k = -90; k < 120; k += 8)
      for (let y of [0, 30]) rect(g, '#522e2624', k, y, 4, 12)
    g.restore()
  }
  const pools = s.walls.filter((w) => w.t === 'water')
  for (let border of [10, 6, 3, 0]) {
    for (let w of pools) {
      g.fillStyle =
        border === 10
          ? p[3]
          : border === 6
            ? '#604c46'
            : border === 3
              ? '#b1f3df'
              : '#348faf'
      g.beginPath()
      g.roundRect(
        w.x * X - border,
        w.y * Y - border,
        X + 2 * border,
        Y + 2 * border,
        11,
      )
      g.fill()
    }
  }
  for (const w of pools)
    for (let j = 0; j < 22; j++)
      rect(
        g,
        j % 4 ? '#256e9855' : '#8ce5eeb0',
        w.x * X + rand() * 46,
        w.y * Y + rand() * 48 + 4,
        5 + rand() * 11,
        3,
      )
  const shade = (x, y, w, h, dx, dy) => {
    const gr = g.createLinearGradient(x, y, x + dx, y + dy)
    gr.addColorStop(0, '#02123362')
    gr.addColorStop(1, '#04122f00')
    rect(g, gr, x, y, w, h)
  }
  shade(0, 0, W, 60, 0, 60)
  shade(0, 0, 55, H, 55, 0)
  shade(W, 0, -55, H, -55, 0)
  shade(0, H, W, -45, 0, -45)
}
function walls(g, s) {
  for (const w of s.walls) {
    if (w.t === 'water') continue
    const x = w.x * X + 32,
      y = w.y * Y + 56
    shadow(g, x, y - 8, 37, 13)
    if (w.t === 'rock') sprite(g, 4 * s.map + 2, x, y + 3, 75, 73)
    else {
      sprite(g, w.t === 'steel' ? 13 : 12, x, y + 6, 77, 81)
      if (w.h <= 2) {
        g.strokeStyle = '#301a22'
        g.lineWidth = 4
        g.beginPath()
        g.moveTo(x - 6, y - 56)
        g.lineTo(x + 9, y - 38)
        g.lineTo(x - 7, y - 27)
        g.lineTo(x + 4, y - 12)
        g.stroke()
        if (w.h === 1) {
          g.globalAlpha = 0.75
          sprite(g, 15, x, y, 54, 60)
          g.globalAlpha = 1
        }
      }
    }
  }
  if (s.base) {
    sprite(g, 14, W / 2, H - 48, 78, 84)
    rect(g, '#13182a', W / 2 - 34, H - 46, 68, 10)
    rect(g, '#61ffcf', W / 2 - 32, H - 44, s.base.h * 8, 6)
  }
}
function tank(g, t, own) {
  const x = t.x * X,
    y = t.y * Y,
    i = t.bot ? (t.role === 'siege' ? 3 : 2) : own || t.kills != null ? 0 : 1
  const u = armor.width / 2,
    v = armor.height / 2
  g.save()
  g.translate(x, y)
  shadow(g, 0, 12, 34, 22)
  if (t.shield) {
    g.strokeStyle = '#97f8ff'
    g.lineWidth = 3
    g.fillStyle = '#3acce944'
    g.beginPath()
    g.arc(0, 0, 39, 0, pi * 2)
    g.fill()
    g.stroke()
  }
  if (t.kills != null) {
    g.filter = 'hue-rotate(' + t.kind * 34 + 'deg)'
    const size = 0.94 + (t.max - 104) / 400
    g.scale(size, size)
  }
  const art = () =>
    g.drawImage(
      armor,
      (i % 2) * u,
      Math.floor(i / 2) * v,
      u,
      v,
      -41,
      -44,
      82,
      80,
    )
  g.save()
  g.rotate(t.b + pi / 2)
  g.beginPath()
  g.rect(-38, -28, 76, 64)
  g.clip()
  art()
  rect(g, ['#f2a300', '#12add2', '#d91639', '#de5d04'][i], -6, -28, 12, 12)
  g.restore()
  g.save()
  g.rotate(t.a + pi / 2)
  g.beginPath()
  g.rect(-7, -47, 14, 33)
  g.rect(-19, -18, 38, 27)
  g.clip()
  art()
  g.restore()
  if (t.h <= t.max * 0.25) {
    for (let j = 0; j < 3; j++) {
      const rising = (t.c + j * 8) % 24
      rect(
        g,
        '#19213799',
        Math.sin(rising / 6) * 7,
        -18 - rising,
        7 + j * 2,
        8 + j * 2,
      )
    }
  }
  if (t.lock) {
    g.rotate(t.a)
    g.fillStyle = '#ff454585'
    g.fillRect(39, -2, 145, 4)
    rect(g, '#fffacd', 39, -4, 10, 8)
  } else if (own) {
    g.save()
    g.rotate(t.a)
    for (let d = 57; d < 146; d += 15) rect(g, '#ffffcdd4', d, -2, 6, 4)
    g.restore()
  }
  g.restore()
  if (t.kills != null) {
    g.strokeStyle = paint[t.kind]
    g.lineWidth = 3
    g.beginPath()
    g.ellipse(x, y, 36, 33, 0, 0, pi * 2)
    g.stroke()
  }
  if (own || !t.bot || t.h < t.max) {
    rect(g, '#10142c', x - 23, y + 35, 46, 8)
    rect(
      g,
      t.bot || (t.kills != null && !own)
        ? '#ff5252'
        : own
          ? '#ffdc35'
          : '#4fe5ff',
      x - 21,
      y + 37,
      (42 * t.h) / t.max,
      4,
    )
  }
  if (!own && !t.bot) {
    g.font = '900 18px sans-serif'
    g.lineWidth = 5
    g.strokeStyle = '#0b102d'
    g.textAlign = 'center'
    g.fillStyle = t.kills != null ? '#ffb6ad' : '#bff4ff'
    g.strokeText(t.name, x, y - 43, 126)
    g.fillText(t.name, x, y - 43, 126)
  }
  if (own) {
    g.fillStyle = '#ffe253'
    g.strokeStyle = '#29172b'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(x - 11, y - 58)
    g.lineTo(x + 11, y - 58)
    g.lineTo(x, y - 46)
    g.closePath()
    g.fill()
    g.stroke()
  }
}
export function preview(canvas, map, mode) {
  const W = mode === 2 ? 2688 : 1344,
    H = mode === 2 ? 1456 : 728
  canvas.width = 448
  canvas.height = 244
  let g = canvas.getContext('2d'),
    s = {
      map,
      walls: mode === 2 ? landscape(map).walls : terrain(map, mode),
      base: mode ? null : { h: 8 },
    }
  let layer = document.createElement('canvas')
  layer.width = W
  layer.height = H
  let ctx = layer.getContext('2d')
  ground(ctx, s, 0, 0, W, H)
  walls(ctx, s)
  g.drawImage(layer, 0, 0, 448, 244)
}
let bg = document.createElement('canvas'),
  key = '',
  ox,
  oy
let tracks = [],
  lastTick = -1
const positions = new Map()
function drawTracks(g, s) {
  if (s.time < lastTick || s.delay) {
    tracks = []
    positions.clear()
  }
  lastTick = s.time
  for (const t of [...s.players, ...s.bots]) {
    if (!t.h) continue
    const x = t.x * X,
      y = t.y * Y,
      prev = positions.get(t.id)
    if (prev && Math.hypot(prev.x - x, prev.y - y) < 9) continue
    positions.set(t.id, { x, y })
    tracks.push({ x, y, a: t.b, at: s.time })
  }
  tracks = tracks.filter((p) => s.time - p.at < 72)
  for (const p of tracks) {
    g.save()
    g.translate(p.x, p.y)
    g.rotate(p.a)
    g.globalAlpha = 0.27 * (1 - (s.time - p.at) / 72)
    for (const y of [-27, 15]) rect(g, '#26193a', -21, y, 5, 12)
    g.restore()
  }
}
export function draw(c, s, id, effects) {
  const br = s.mode === 2,
    scale = br
      ? Math.max(c.clientWidth / 1640, c.clientHeight / 1140)
      : Math.min(c.clientWidth / (W + 52), c.clientHeight / (H + 46))
  if (!scale) return
  let width = Math.ceil(c.clientWidth / scale),
    height = Math.ceil(c.clientHeight / scale)
  ox = Math.floor((width - W) / 2)
  oy = Math.floor((height - H) / 2)
  const me = s.players.find((p) => p.id === id)
  if (br) {
    const focus = me.h ? me : s.players.find((p) => p.h) || me
    ox = Math.round(
      Math.min(20, Math.max(width - W * 2 - 20, width / 2 - focus.x * X)),
    )
    oy = Math.round(
      Math.min(20, Math.max(height - H * 2 - 20, height / 2 - focus.y * Y)),
    )
  }
  const k = [s.map, width, height, br].join()
  if (k !== key) {
    c.width = bg.width = width
    c.height = bg.height = height
    key = k
    const ctx = bg.getContext('2d')
    if (br) {
      bg.width = W * 2 + 40
      bg.height = H * 2 + 40
      ctx.translate(20, 20)
      ground(ctx, s, 20, 20, W * 2, H * 2)
      for (const b of s.bushes)
        for (let j = 0; j < 7; j++)
          sprite(
            ctx,
            4 * s.map + 3,
            b.x * X + Math.cos(j) * 49,
            b.y * Y + Math.sin(j) * 34 + 39,
            92,
            84,
          )
    } else {
      ctx.translate(ox, oy)
      ground(ctx, s, ox, oy)
    }
  }
  const g = c.getContext('2d')
  const shake =
    effects && s.fx.some((f) => f.big && f.life >= 7)
      ? Math.random() * 8 - 4
      : 0
  g.setTransform(1, 0, 0, 1, ox + Math.round(shake), oy)
  g.drawImage(bg, br ? -20 : -ox, br ? -20 : -oy)
  if (effects)
    for (let w of s.walls)
      if (w.t === 'water')
        rect(
          g,
          '#c9fff5',
          w.x * X + 8 + Math.sin(s.time / 12) * 5,
          w.y * Y + 32,
          23,
          3,
        )
  if (effects) drawTracks(g, s)
  walls(g, s)
  for (let d of s.drops) {
    const x = d.x * X,
      y = d.y * Y + Math.sin(s.time / 6) * 3
    if (br) {
      const col = ['#f3486a', '#27d9ed', '#b277ff'][d.type]
      shadow(g, x, y + 16, 24, 9)
      rect(g, '#101329', x - 24, y - 24, 48, 48)
      rect(g, col, x - 20, y - 20, 40, 40)
      if (!d.type) {
        rect(g, '#ffdf61', x - 4, y - 20, 8, 40)
        rect(g, '#ffdf61', x - 20, y - 10, 40, 7)
      }
      g.font = '900 29px monospace'
      g.textAlign = 'center'
      g.lineWidth = 4
      g.strokeStyle = '#191328'
      g.fillStyle = 'white'
      const text = ['?', '+', 'A'][d.type]
      g.strokeText(text, x, y + 11)
      g.fillText(text, x, y + 11)
      continue
    }
    rect(g, '#081129', x - 20, y - 20, 40, 40)
    rect(g, ['#239358', '#e68b12', '#158ed3'][d.type], x - 17, y - 17, 34, 34)
    g.font = 'bold 26px monospace'
    g.fillStyle = 'white'
    g.textAlign = 'center'
    g.fillText(['+', '»', '◆'][d.type], x, y + 9)
  }
  for (let t of [...s.bots, ...s.players]) if (t.h) tank(g, t, t.id === id)
  for (let b of s.shots) {
    g.save()
    g.translate(b.x * X, b.y * Y - 4)
    g.rotate(b.a)
    const col = b.bot || (br && b.owner !== id) ? '#ff373e' : '#ffb714'
    if (effects) {
      g.shadowColor = col
      g.shadowBlur = 10
    }
    rect(g, col, -16, -6, 23, 12)
    rect(g, b.bot ? '#ffaba4' : '#ffffcf', -8, -4, 13, 8)
    g.restore()
  }
  for (let f of s.fx) {
    let x = f.x * X,
      y = f.y * Y
    if (f.big) sprite(g, 15, x, y + 34, 75, 78)
    for (let j = 0; j < (effects ? 18 : 4); j++) {
      const d = (11 - f.life) * (f.big ? 5 : 2) * (0.5 + (j % 4) / 4)
      rect(
        g,
        ['#ff5e15', '#fff8b0', '#ffcf28', '#853825'][j % 4],
        x + Math.cos(j * 7) * d - 5,
        y + Math.sin(j * 7) * d - 6,
        f.life + 3,
        f.life + 3,
      )
    }
  }
  if (br) {
    g.beginPath()
    g.rect(0, 0, W * 2, H * 2)
    g.moveTo(W + s.radius * X, H)
    g.ellipse(W, H, s.radius * X, s.radius * Y, 0, 0, pi * 2)
    g.fillStyle = '#9523cf64'
    g.fill('evenodd')
    g.strokeStyle = '#80fff9'
    g.lineWidth = 5
    g.stroke()
    const a = s.plane
    if (a) {
      const x = a.x * X,
        y = a.y * Y
      g.strokeStyle = '#ffe067'
      g.beginPath()
      g.arc(x, y, 40, 0, pi * 2)
      g.stroke()
      g.save()
      g.translate(x + (90 - a.eta) * 14, y - 110)
      g.fillStyle = '#202e47'
      g.strokeStyle = 'white'
      g.lineWidth = 3
      const shape = new Path2D(
        'M-52 -7L-48 -25H-37L-32 -9H-10L-29 -56H-14L15 -10H42L58 0L42 10H15L-14 56H-29L-10 9H-32L-37 25H-48Z',
      )
      g.fill(shape)
      g.stroke(shape)
      g.restore()
      if (a.eta < 90) {
        rect(g, '#29d7ff', x - 18, y - a.eta - 18, 36, 36)
        g.fillStyle = 'white'
        g.beginPath()
        g.arc(x, y - a.eta - 30, 32, pi, 2 * pi)
        g.fill()
      }
    }
    g.save()
    g.resetTransform()
    const z = Math.min(width / 178, height / 110, 5),
      left = width - z * 42 - 14
    g.translate(left, 14)
    g.scale(z, z)
    rect(g, '#060e25ce', 0, 0, 42, 26)
    g.beginPath()
    g.rect(0, 0, 42, 26)
    g.clip()
    for (const w of s.walls)
      rect(g, w.t === 'water' ? '#3977aa' : '#597187', w.x, w.y, 1, 1)
    for (const b of s.bushes) rect(g, '#348058', b.x, b.y, 1.5, 1.5)
    g.strokeStyle = '#60faff'
    g.lineWidth = 0.6
    g.beginPath()
    g.arc(21, 13, s.radius, 0, pi * 2)
    g.stroke()
    for (const p of s.players)
      if (p.h)
        rect(g, p.id === id ? '#ffef41' : '#ff4343', p.x - 0.5, p.y - 0.5, 2, 2)
    if (a) rect(g, '#40ebff', a.x, a.y, 2, 2)
    g.restore()
  }
}
export function direction(c, p, e) {
  const r = c.getBoundingClientRect()
  return Math.atan2(
    (((e.clientY - r.top) * c.height) / r.height - oy) / Y - p.y,
    (((e.clientX - r.left) * c.width) / r.width - ox) / X - p.x,
  )
}
