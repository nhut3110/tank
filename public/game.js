import { TurretAim } from './aim.mjs'
import { soundSystem } from './audio.mjs'
import { fleet, cards } from './royale.mjs'
import { join, tick } from './core.mjs'
import { ready, draw, preview, direction, lowEnd } from './render.mjs'
import {
  biomes,
  biome,
  normalizeSeed,
  randomSeed,
  randomName,
  BR_CENTER,
} from './world.mjs'
import icon from './icons.mjs'
import qrcode from './qrcode.mjs'

const $ = (id) => document.getElementById(id),
  panel = $('panel'),
  c = $('field')
const levels = ['Dễ', 'Thường', 'Khó'],
  modes = ['Phòng thủ', 'Sinh tồn', 'Battle Royale']
const origin =
  location.hostname === 'tank.mndp.cloud' ||
  location.hostname.endsWith('.vercel.app')
    ? 'https://tank-front.vominhnhut31102002.workers.dev'
    : location.origin
const cfg = {
  name: '',
  volume: 60,
  music: 45,
  sfx: 85,
  zoom: 100,
  stick: 100,
  sensitivity: 100,
  guide: true,
  mute: false,
  fx: true,
  pads: matchMedia('(pointer:coarse)').matches,
  map: 0,
  mode: 0,
  level: 1,
  hp: 5,
  seed: '',
}
try {
  Object.assign(cfg, JSON.parse(localStorage.getItem('tank-options-v2')))
} catch {}
if (!cfg.name || cfg.name === 'Chỉ huy') cfg.name = randomName()
if (!Number.isInteger(cfg.hp) || cfg.hp < 3 || cfg.hp > 15) cfg.hp = 5

for (const [key, lo, hi] of [
  ['zoom', 75, 160],
  ['stick', 70, 145],
  ['sensitivity', 50, 160],
  ['volume', 0, 100],
  ['music', 0, 100],
  ['sfx', 0, 100],
])
  cfg[key] = Math.min(
    hi,
    Math.max(lo, Number.isFinite(cfg[key]) ? cfg[key] : 100),
  )
const sound = soundSystem(cfg)
const aim = new TurretAim()
let s,
  id,
  local,
  ws,
  code = '',
  view = '',
  prev = '',
  x = 0,
  y = 0,
  firing = false,
  keys = new Set(),
  toastTimer,
  countdown,
  token = 0,
  lastDelayNum = 0,
  fightBannerUntil = 0,
  qrStream = null,
  qrTimer = 0

const safe = (v) => String(v).replace(/[&<>"']/g, '')
const act = (key, text, ic = '', gold = false) =>
  '<button id="' +
  key +
  '" class="action ' +
  (gold ? 'gold' : '') +
  '">' +
  icon(ic) +
  text +
  '</button>'
const bind = (id, fn) => {
  const el = $(id)
  if (el) el.onclick = fn
}
const template = () =>
  '<label for="nickname">Tên chỉ huy</label><div class="inputRow"><input id="nickname" maxlength="16" value="' +
  safe(cfg.name) +
  '" autocomplete="off"><button type="button" id="rollName" class="square diceBtn" title="Đổi tên ngẫu nhiên" aria-label="Đổi tên ngẫu nhiên">' +
  icon('dice') +
  '</button></div>'
function bindDice() {
  bind('rollName', () => {
    const input = $('nickname')
    if (input) {
      input.value = randomName()
      input.focus()
    }
  })
}
function saveName() {
  const el = $('nickname')
  if (!el) return
  cfg.name =
    el.value.replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim() || randomName()
  save()
  if (s) send({ cmd: 'name', name: cfg.name })
}
function save() {
  try {
    localStorage.setItem('tank-options-v2', JSON.stringify(cfg))
  } catch {}
  $('nick').textContent = cfg.name
  $('audio').innerHTML = icon(cfg.mute || !cfg.volume ? 'volume-x' : 'volume-3')
  applyControls()
  $('sparks').hidden = !cfg.fx || !$('battle').hidden
  document.body.classList.toggle('lowfx', lowEnd || !cfg.fx)
}
function applyControls() {
  aim.guide = cfg.guide
  $('pad').hidden = !cfg.pads
  $('battle').style.setProperty('--stick', cfg.stick / 100)
  sound.configure()
}
document.addEventListener('pointerdown', sound.resume)
document.addEventListener('touchend', sound.resume, { passive: true })
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) sound.play('tap', 0.5)
})
const rotate = $('rotate')
const portrait = matchMedia('(orientation:portrait) and (pointer:coarse)')
rotate.oncancel = (e) => e.preventDefault()
function checkRotation() {
  if (portrait.matches) {
    if (rotate.open) return
    releaseInput()
    if (local && s?.run && !s.pause && !view) pause()
    rotate.showModal()
    stopLoop()
  } else if (rotate.open) {
    rotate.close()
    if (s && !s.pause && !s.pick && !s.end) startLoop()
  }
  sound.visibility(document.hidden || portrait.matches)
}
portrait.addEventListener('change', checkRotation)
function stopQR() {
  clearTimeout(qrTimer)
  qrTimer = 0
  if (qrStream) {
    for (const tr of qrStream.getTracks()) tr.stop()
    qrStream = null
  }
}

function hide() {
  stopQR()
  if (panel.open) panel.close()
  view = ''
  clearInterval(countdown)
  panel.innerHTML = ''
}
function modal(page, title, body, close = hide, wide = false) {
  stopQR()
  clearInterval(countdown)
  view = page
  panel.dataset.page = page
  panel.className = wide ? 'wide' : ''
  panel.innerHTML =
    '<div class="line"><h2>' +
    title +
    '</h2>' +
    (close
      ? '<button id="dismiss" aria-label="Đóng" class="square">' +
        icon('close') +
        '</button>'
      : '') +
    '</div>' +
    body
  if (close) bind('dismiss', close)
  panel.oncancel = (e) => {
    e.preventDefault()
    close?.()
  }
  if (!panel.open) {
    if (rotate.open) rotate.close()
    panel.showModal()
    if (portrait.matches) rotate.showModal()
  }
  panel.scrollTop = 0
  bindDice()
}
function toast(text) {
  clearTimeout(toastTimer)
  $('toast').textContent = text
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 3500)
}
function status() {
  $('status').textContent = navigator.onLine ? 'Trực tuyến' : 'Ngoại tuyến'
  $('status').classList.toggle('off', !navigator.onLine)
}
ononline = onoffline = status
status()
for (let el of document.querySelectorAll('[data-i]'))
  el.innerHTML = icon(el.dataset.i)
const sparkCount = lowEnd
  ? 10
  : matchMedia('(pointer:coarse)').matches
    ? 16
    : 30
for (let i = 0; i < sparkCount; i++) {
  let e = document.createElement('i')
  e.style.cssText =
    'left:' +
    Math.random() * 98 +
    '%;animation-delay:-' +
    Math.random() * 9 +
    's;animation-duration:' +
    (4 + Math.random() * 7) +
    's'
  $('sparks').append(e)
}
save()

// Subtle GPU-composited parallax on welcome screen (desktop only).
if (!lowEnd && matchMedia('(hover:hover)').matches) {
  window.addEventListener(
    'pointermove',
    (e) => {
      if ($('home').hidden) return
      const rx = (e.clientX / window.innerWidth - 0.5) * -14
      const ry = (e.clientY / window.innerHeight - 0.5) * -10
      $('scene').style.setProperty('--px', rx.toFixed(1) + 'px')
      $('scene').style.setProperty('--py', ry.toFixed(1) + 'px')
    },
    { passive: true },
  )
}

bind('profile', () => {
  modal('profile', 'Hồ sơ', template() + act('ok', 'Lưu', 'check', true))
  bind('ok', () => {
    saveName()
    hide()
  })
  $('nickname').select()
})
bind('audio', () => {
  if (!cfg.volume) {
    cfg.volume = 45
    cfg.mute = false
  } else cfg.mute = !cfg.mute
  save()
})
if (!document.fullscreenEnabled) $('full').hidden = true
bind('full', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('Trình duyệt chưa hỗ trợ toàn màn hình')
  }
})
function settings(back = hide) {
  const sliders = [
    ['zoom', 'focus', 'Thu phóng', 75, 160, 5],
    ['stick', 'joystick', 'Cỡ cần lái', 70, 145, 5],
    ['sensitivity', 'crosshair', 'Độ nhạy ngắm', 50, 160, 5],
    ['hp', 'heart', 'Máu khởi điểm', 3, 15, 1],
    ['volume', 'volume-3', 'Âm lượng', 0, 100, 1],
    ['music', 'music', 'Nhạc nền', 0, 100, 1],
    ['sfx', 'bomb', 'Hiệu ứng âm thanh', 0, 100, 1],
  ]
  const before = { ...cfg }
  function cancel() {
    Object.assign(cfg, before)
    applyControls()
    back()
  }
  modal(
    'options',
    'Cài đặt',
    template() +
      '<div class="settingsGrid">' +
      sliders
        .map(
          ([key, ic, title, min, max, step]) =>
            '<div class="setting"><label for="set-' +
            key +
            '">' +
            icon(ic) +
            title +
            '<output id="' +
            key +
            'Out"></output></label><input type="range" id="set-' +
            key +
            '" min="' +
            min +
            '" max="' +
            max +
            '" step="' +
            step +
            '" value="' +
            cfg[key] +
            '"></div>',
        )
        .join('') +
      '<div class="line"><label for="guideLine">' +
      icon('target') +
      'Đường ngắm</label><input id="guideLine" type="checkbox"></div>' +
      '<div class="line"><label for="fx">' +
      icon('zap') +
      'Rung & hiệu ứng</label><input id="fx" type="checkbox"></div><div class="line"><label for="pads">' +
      icon('gamepad') +
      'Cần cảm ứng</label><input id="pads" type="checkbox"></div></div>' +
      act('ok', 'Lưu', 'check', true),
    cancel,
    true,
  )
  for (const [key] of sliders) {
    const el = $('set-' + key)
    $(key + 'Out').value = cfg[key] + (key === 'hp' ? '' : '%')
    el.oninput = () => {
      cfg[key] = +el.value
      if (['music', 'volume', 'sfx'].includes(key)) cfg.mute = false
      $(key + 'Out').value = el.value + (key === 'hp' ? '' : '%')
      applyControls()
      if (key === 'zoom' && s && loaded) draw(c, s, id, cfg.fx, cfg.zoom, aim)
    }
    if (key === 'sfx') el.onchange = () => sound.play('cannon', 0.6)
  }
  for (const k of ['guide', 'fx', 'pads']) {
    const toggle = $(k === 'guide' ? 'guideLine' : k)
    toggle.checked = cfg[k]
    toggle.onchange = () => {
      cfg[k] = toggle.checked
      applyControls()
    }
  }
  bind('ok', () => {
    if (!cfg.volume) cfg.mute = true
    saveName()
    back()
  })
}
bind('settings', () => settings())
bind(
  'guide',
  () =>
    modal(
      'guide',
      'Hướng dẫn',
      `
 <p><strong>Máy tính</strong> · WASD để lái, chuột hoặc mũi tên để ngắm. Giữ Shift + ← / → để chỉnh góc nhỏ. Bắn tập bằng Space, mũi tên hoặc chuột trái. Esc mở menu.</p>
 <p><strong>Điện thoại</strong> · Xoay ngang để chơi. Cần trái để lái. Kéo cần phải hoặc chạm vào mục tiêu để ngắm. Trong trận, xe tự bắn.</p>
 <p><strong>Môi trường & Seed</strong> · 6 môi trường có hiệu ứng riêng (Băng giảm tốc, Đêm cần đèn pha, Đầm lầy giảm hồi chiêu, Núi lửa tăng sát thương, Hẻm đá đạn nhanh hơn). Nhập Seed bất kỳ để tạo hoặc chia sẻ cùng một địa hình.</p>
 <p><strong>Battle Royale (2–10 người)</strong> · Trong sân tập, kéo cần ngắm để bắn bia. Vòng bo thu chậm hơn và có 30% khả năng lệch tâm. Bấm Q dùng kỹ năng, 1–3 chọn thẻ tím. Kiện thả dù tồn tại vĩnh viễn đến khi được nhặt.</p>
 <p><strong>Chơi cùng bạn</strong> · Tạo phòng rồi chia sẻ mã, link hoặc quét QR. Trong co-op, bấm V hoặc biểu tượng ăng-ten để gọi hỗ trợ.</p>
 ` + act('got', 'Đã hiểu', 'check', true),
    ) || bind('got', hide),
)

function config(online) {
  if (!online && cfg.mode === 2) cfg.mode = 0
  const choice = (k, v, title, ic = '') =>
    '<button class="option" data-key="' +
    k +
    '" data-v="' +
    v +
    '">' +
    icon(ic) +
    title +
    '</button>'
  modal(
    'config',
    online ? 'Tạo phòng' : 'Chơi đơn',
    '<div class="row">' +
      choice('mode', 0, modes[0], 'shield') +
      choice('mode', 1, modes[1], 'skull') +
      (online ? choice('mode', 2, modes[2], 'target') : '') +
      '</div><p id="mission"></p><div class="eyebrow">Chiến trường</div><div class="mapGrid">' +
      biomes
        .map(
          (b, i) =>
            '<button class="map" data-key="map" data-v="' +
            i +
            '"><canvas id="preview' +
            i +
            '"></canvas><span>' +
            b.name +
            '</span></button>',
        )
        .join('') +
      '<button class="map randomTile" data-key="map" data-v="' +
      biomes.length +
      '"><div class="randArt">' +
      icon('dice') +
      '</div><span>Ngẫu nhiên</span></button></div><p id="envDesc" class="envDesc"></p>' +
      '<div class="seedRow"><div><label for="seedInput">Mã bản đồ</label><div class="inputRow"><input id="seedInput" maxlength="14" placeholder="Tự động" value="' +
      safe(cfg.seed || '') +
      '" autocomplete="off"><button type="button" id="rollSeed" class="square diceBtn" title="Tạo seed ngẫu nhiên" aria-label="Tạo seed ngẫu nhiên">' +
      icon('dice') +
      '</button></div></div><div><label for="cfgHp">Máu · <b id="cfgHpVal">' +
      cfg.hp +
      '</b></label><input id="cfgHp" type="range" min="3" max="15" value="' +
      cfg.hp +
      '"></div></div>' +
      '<div id="levelTitle" class="eyebrow">Độ khó</div><div class="row">' +
      levels.map((n, i) => choice('level', i, n)).join('') +
      '</div>' +
      (online ? template() : '') +
      act(
        'go',
        online ? 'Tạo phòng' : 'Xuất trận',
        online ? 'users' : 'play',
        true,
      ),
    hide,
    true,
  )
  let previewKey = '',
    previewTimer
  function drawPreviews() {
    const seed = normalizeSeed($('seedInput')?.value || '')
    const k = cfg.mode + '|' + seed
    if (k === previewKey) return
    previewKey = k
    ready.then(() => {
      if (view === 'config')
        biomes.forEach((_, i) => preview($('preview' + i), i, cfg.mode, seed))
    })
  }
  function refresh() {
    for (let el of panel.querySelectorAll('[data-key]')) {
      el.classList.toggle('active', cfg[el.dataset.key] === +el.dataset.v)
      el.setAttribute('aria-pressed', el.classList.contains('active'))
      el.onclick = () => {
        cfg[el.dataset.key] = +el.dataset.v
        refresh()
      }
    }
    const mission = $('mission')
    mission.textContent =
      cfg.mode === 2 ? '2–10 người' : online ? '1–4 người' : ''
    $('levelTitle').hidden = $('levelTitle').nextElementSibling.hidden =
      cfg.mode === 2
    $('envDesc').textContent =
      cfg.map === biomes.length
        ? 'Ngẫu nhiên'
        : [
            'Rừng rậm',
            'Đạn +12%',
            'Tốc độ −15%',
            'Tầm nhìn hẹp',
            'Hồi chiêu −15%',
            'Sát thương +12%',
          ][cfg.map]
    drawPreviews()
  }
  $('seedInput').oninput = () => {
    $('seedInput').value = normalizeSeed($('seedInput').value)
    cfg.seed = $('seedInput').value
    clearTimeout(previewTimer)
    previewTimer = setTimeout(() => {
      if (view === 'config') drawPreviews()
    }, 140)
  }
  bind('rollSeed', () => {
    cfg.seed = randomSeed()
    $('seedInput').value = cfg.seed
    drawPreviews()
  })
  $('cfgHp').oninput = (e) => {
    cfg.hp = +e.target.value
    $('cfgHpVal').textContent = cfg.hp
  }
  refresh()
  bind('go', () => {
    cfg.seed = normalizeSeed($('seedInput').value)
    if (online) {
      saveName()
      connect(fresh(), true)
    } else {
      save()
      solo()
    }
  })
}
bind('solo', () => config(false))
bind('create', () => config(true))
bind('enter', () => entry())

function extractRoomCode(raw) {
  if (!raw) return ''
  try {
    const u = new URL(raw)
    const r = u.searchParams.get('room')
    if (r)
      return r
        .toUpperCase()
        .replace(/[^A-Z2-9]/g, '')
        .slice(0, 6)
  } catch {}
  const m = String(raw)
    .toUpperCase()
    .match(/[A-Z2-9]{6}/)
  return m ? m[0] : ''
}

async function startQRScanner(onCode) {
  stopQR()
  const box = $('qrScanBox')
  const msg = $('invalid')
  if (!navigator.mediaDevices?.getUserMedia) {
    msg.textContent =
      'Thiết bị không hỗ trợ camera. Hãy nhập mã phòng hoặc dán link.'
    return
  }
  if (!('BarcodeDetector' in window)) {
    msg.textContent =
      'Trình duyệt chưa hỗ trợ quét QR trực tiếp. Hãy dùng camera máy để mở link QR hoặc nhập mã 6 ký tự.'
    return
  }
  try {
    msg.textContent = ''
    box.hidden = false
    const video = $('qrVideo')
    qrStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    })
    video.srcObject = qrStream
    await video.play()
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    const scan = async () => {
      if (!qrStream) return
      try {
        const list = await detector.detect(video)
        for (const item of list) {
          const found = extractRoomCode(item.rawValue)
          if (/^[A-Z2-9]{6}$/.test(found)) {
            stopQR()
            box.hidden = true
            onCode(found)
            return
          }
        }
      } catch {}
      qrTimer = setTimeout(scan, 180)
    }
    scan()
  } catch {
    stopQR()
    box.hidden = true
    msg.textContent =
      'Không mở được camera. Hãy cấp quyền camera hoặc nhập mã phòng.'
  }
}

function entry(value = '') {
  modal(
    'enter',
    'Vào phòng',
    template() +
      '<label for="code">Mã phòng hoặc link</label><div class="inputRow"><input id="code" autocomplete="off" placeholder="ABC234" maxlength="64" value="' +
      safe(value) +
      '"><button type="button" id="scanQR" class="square diceBtn" title="Quét mã QR" aria-label="Quét mã QR">' +
      icon('scan-line') +
      '</button></div>' +
      '<div id="qrScanBox" class="qrScanBox" hidden><video id="qrVideo" playsinline muted></video><div class="qrFrame"></div><button type="button" id="stopQR" class="option">Đóng camera</button></div>' +
      '<p id="invalid"></p>' +
      act('go', 'Tham gia', 'login', true),
  )
  const codebox = $('code')
  codebox.oninput = () => {
    const raw = codebox.value.trim()
    if (raw.includes('room=')) {
      const parsed = extractRoomCode(raw)
      if (parsed) codebox.value = parsed
    } else {
      codebox.value = raw
        .toUpperCase()
        .replace(/[^A-Z2-9]/g, '')
        .slice(0, 6)
    }
  }
  bind('scanQR', () =>
    startQRScanner((found) => {
      codebox.value = found
      saveName()
      connect(found)
    }),
  )
  bind('stopQR', () => {
    stopQR()
    $('qrScanBox').hidden = true
  })
  bind('go', () => {
    const key =
      extractRoomCode(codebox.value) || codebox.value.trim().toUpperCase()
    if (!/^[A-Z2-9]{6}$/.test(key)) {
      $('invalid').textContent = 'Nhập đủ 6 ký tự từ A–Z hoặc 2–9.'
      return
    }
    saveName()
    connect(key)
  })
  if (!value) codebox.focus()
}
function fresh() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => alphabet[n % 32],
  ).join('')
}
function send(k) {
  const data = JSON.stringify(k)
  if (local) local.clients.get(0).receive(data)
  else if (ws?.readyState === 1) ws.send(data)
}
function options() {
  send({
    cmd: 'config',
    level: cfg.level,
    map: cfg.map,
    mode: cfg.mode,
    hp: cfg.hp,
    seed: cfg.seed || randomSeed(),
  })
}
function solo() {
  local = { clients: new Map(), local: true }
  id = 0
  join(local, { send() {} }, cfg.name)
  options()
  send({ cmd: 'start' })
  s = local.s
  s.host = id
  play()
}

// Uncapped requestAnimationFrame loop (60/120/144/240+ FPS) with fixed 30Hz physics accumulator for solo.
let raf = 0,
  simAccum = 0,
  lastLoopAt = 0,
  fpsFrames = 0,
  fpsAt = 0
function stopLoop() {
  if (raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  lastLoopAt = 0
  simAccum = 0
}
function startLoop() {
  if (raf || rotate.open || document.hidden) return
  lastLoopAt = performance.now()
  fpsAt = lastLoopAt
  fpsFrames = 0
  const step = (now) => {
    raf = 0
    if (
      !s ||
      $('battle').hidden ||
      document.hidden ||
      s.end ||
      s.pause ||
      s.pick
    )
      return
    const dt = Math.min(0.1, Math.max(0, (now - lastLoopAt) / 1000))
    lastLoopAt = now
    input(dt)
    if (local && s.run) {
      simAccum += dt
      let steps = 0
      while (simAccum >= 1 / 30 && steps < 4) {
        tick(local)
        simAccum -= 1 / 30
        steps++
      }
      if (steps) updateHUD()
    }
    if (loaded) draw(c, s, id, cfg.fx, cfg.zoom, aim)
    fpsFrames++
    if (now - fpsAt >= 500) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsAt))
      setText($('fps'), fps + ' FPS')
      fpsFrames = 0
      fpsAt = now
    }
    if (fightBannerUntil && now > fightBannerUntil) {
      fightBannerUntil = 0
      if (!s.delay) $('countdown').hidden = true
    }
    raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

// A reload restores just this tab. A recently closed tab can also be
// reopened explicitly from the home screen, on the same browser profile.
const returnKey = 'tank-return-v1'
const grace = 60000
let seat,
  retryTimer,
  returnTimer,
  deadline = 0,
  attempts = 0
function readSeat(store) {
  try {
    const v = JSON.parse(window[store].getItem(returnKey))
    if (
      /^[A-Z2-9]{6}$/.test(v?.room) &&
      typeof v.ticket === 'string' &&
      v.ticket.length === 36
    )
      return v
  } catch {}
}
function remember(store) {
  try {
    window[store].setItem(returnKey, JSON.stringify(seat))
  } catch {}
}
function forget(replaced = false) {
  for (const store of ['sessionStorage', 'localStorage']) {
    if (replaced && store === 'localStorage') continue
    try {
      if (seat && readSeat(store)?.ticket === seat.ticket)
        window[store].removeItem(returnKey)
    } catch {}
  }
  seat = null
}
function offerReturn() {
  const v = readSeat('localStorage')
  const el = $('returnRoom')
  clearTimeout(returnTimer)
  el.hidden = !v || !v.until || v.until <= Date.now()
  if (el.hidden) {
    if (v?.until <= Date.now()) {
      try {
        localStorage.removeItem(returnKey)
      } catch {}
    }
    return
  }
  el.textContent = 'Vào lại · ' + v.room
  el.onclick = () => recover(v)
  returnTimer = setTimeout(offerReturn, v.until - Date.now() + 10)
}
function saveReturn() {
  if (!seat) return
  seat.until ||= Date.now() + grace
  remember('sessionStorage')
  remember('localStorage')
}
function recover(v) {
  seat = v
  if (!seat) return
  saveReturn()
  deadline = seat.until
  attempts = 0
  reconnect()
}
function reconnect() {
  clearTimeout(retryTimer)
  if (!seat) return
  if (Date.now() >= deadline) return home('Hết thời gian giữ chỗ.')
  if (navigator.onLine) connect(seat.room, false, seat.ticket)
  else {
    modal('wait', 'Đang chờ mạng…', '<p>Phòng ' + seat.room + '</p>', () =>
      home(),
    )
    retryTimer = setTimeout(reconnect, 1000)
  }
}
function detach() {
  stopLoop()
  clearInterval(countdown)
  sound.suspend(true)
  resetInput()
  clearTimeout(retryTimer)
  token++
  ws?.close()
  ws = s = null
  leaveWarmup()
  $('countdown').hidden = true
}
function interrupted() {
  detach()
  if (!seat) return home('Mất kết nối với phòng.')
  saveReturn()
  deadline = seat.until
  if (Date.now() >= deadline) return home('Hết thời gian giữ chỗ.')
  modal('wait', 'Đang kết nối lại…', '<p>Phòng ' + seat.room + '</p>', () =>
    home(),
  )
  retryTimer = setTimeout(reconnect, Math.min(4000, 400 * 2 ** attempts++))
}
window.addEventListener('offline', () => {
  if (seat && ws) interrupted()
})
window.addEventListener('online', () => {
  if (seat && !ws && view === 'wait') reconnect()
})
window.addEventListener('pagehide', () => {
  if (!seat) return
  saveReturn()
  detach()
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted && seat) recover(seat)
})
window.addEventListener('storage', (event) => {
  if (event.key === returnKey) offerReturn()
})

function home(message = '', replaced = false) {
  clearTimeout(retryTimer)
  if (ws?.readyState === 1 && seat) ws.send('leave')
  forget(replaced)
  offerReturn()
  sound.setScene(-1)
  stopLoop()
  token++
  ws?.close(4000)
  local = ws = s = null
  code = ''
  lastDelayNum = 0
  fightBannerUntil = 0
  resetInput()
  hide()
  $('home').hidden = false
  $('scene').hidden = false
  $('sparks').hidden = !cfg.fx
  $('battle').hidden = true
  leaveWarmup()
  $('countdown').hidden = true
  history.replaceState(null, '', '/')
  if (message) toast(message)
}

function connect(room, create = false, ticket = '') {
  if (!navigator.onLine) {
    home('Đang ngoại tuyến. Bạn vẫn có thể chơi đơn.')
    return
  }
  code = room
  modal(
    'wait',
    ticket ? 'Đang vào lại…' : 'Đang kết nối…',
    '<p>Phòng ' + room + '</p>',
    () => home(),
  )
  const self = ++token
  ws = new WebSocket(
    origin.replace(/^http/, 'ws') +
      '/room/' +
      room +
      (ticket ? '?resume=1' : create ? '?create=1&recover=1' : '?recover=1'),
  )
  if (ticket)
    ws.onopen = () => {
      if (self === token) ws.send(ticket)
    }
  const timeout = setTimeout(
    () => {
      if (self !== token || s) return
      if (seat) interrupted()
      else home('Không kết nối được máy chủ.')
    },
    ticket ? Math.min(7000, Math.max(1, deadline - Date.now())) : 12000,
  )
  ws.onmessage = (e) => {
    if (self !== token) return
    const state = JSON.parse(e.data)
    if (state.id != null) {
      if (ticket && !state.ticket) return home('Máy chủ chưa hỗ trợ vào lại.')
      id = state.id
      if (state.ticket) {
        forget()
        seat = { room, ticket: state.ticket }
        remember('sessionStorage')
        attempts = 0
        if (ticket) sound.visibility(document.hidden || portrait.matches)
        offerReturn()
      }
      if (!ticket) {
        send({ cmd: 'name', name: cfg.name })
        if (create) options()
      }
      return
    }
    clearTimeout(timeout)
    const old = s
    state.walls ??= old?.walls
    if (state.wallEdits)
      for (const [x, y, h] of state.wallEdits) {
        const i = state.walls.findIndex((w) => w.x === x && w.y === y)
        if (i < 0) continue
        if (h) state.walls[i].h = h
        else state.walls.splice(i, 1)
      }
    if (state.mode === 2 && !state.warmup) state.bushes ??= old?.bushes
    s = state
    if (!s.run && !s.end) {
      if (!s.warmup || !Array.isArray(s.targets)) {
        home('Máy chủ chưa hỗ trợ sân tập. Hãy khởi động lại máy chủ game.')
        return
      }
      if (!old?.warmup) sound.setScene(-1)
      enterWarmup()
      updateHUD()
      return
    }
    if ((!old?.run && s.run) || (!old && s.end)) {
      play()
    }
    if (old?.host !== s.host && (s.pause || s.end)) view = ''
    if (!old?.pause && s.pause && view === 'pause') view = ''
    if (old?.pause && !s.pause && ['pause', 'options', 'invite'].includes(view))
      hide()
    render()
  }
  ws.onclose = (e) => {
    clearTimeout(timeout)
    if (self !== token) return
    if (seat && e.code < 4000) return interrupted()
    home(
      {
        4007: 'Chỗ của bạn đã hết hạn.',
        4008: 'Bạn đã vào lại từ tab khác.',
        4001: 'Phòng đã đầy.',
        4006: 'Trận Battle Royale đã bắt đầu.',
        4002: 'Không tìm thấy phòng hoặc mã đã hết hạn.',
        4003: 'Trận đấu đã kết thúc.',
        4004: 'Mã phòng vừa được sử dụng. Hãy tạo lại.',
        4005: 'Phòng đã được dọn sau 10 phút.',
      }[e.code] || 'Mất kết nối với phòng.',
      e.code === 4008,
    )
  }
}

let rosterKey = ''
function enterWarmup() {
  const br = s.mode === 2,
    host = s.host === id
  if ($('warmupBar').hidden) {
    hide()
    resetInput()
    $('home').hidden = $('scene').hidden = $('sparks').hidden = true
    $('battle').hidden = false
    $('battle').classList.add('training')
    document.querySelector('.score i').innerHTML = icon('crosshair')
    $('warmupBar').hidden = false
    $('warmupBar').innerHTML =
      '<div class="practiceRoster"><button id="openLobby" aria-expanded="false">' +
      icon('users') +
      '<span id="warmupInfo"></span>' +
      icon('chevron-right') +
      '</button><div id="team" hidden></div></div>' +
      '<div class="practiceShare"><button id="bigQR" title="Phóng to mã QR" aria-label="Phóng to mã QR"><canvas class="qr" id="qr"></canvas></button><button id="copy" title="Sao chép liên kết"><strong class="roomCode">' +
      code +
      '</strong>' +
      icon('copy') +
      '</button></div>' +
      '<div class="practiceActions"><button class="square" id="leave" title="Rời phòng" aria-label="Rời phòng">' +
      icon('arrow-left') +
      '</button>' +
      '<button class="option" id="garage">' +
      icon('warehouse') +
      'Đổi xe</button>' +
      '<button class="option gold" id="start">' +
      icon('play') +
      '<span id="startLabel"></span></button></div>'
    $('share').hidden = $('ping').hidden = true
    $('pause').innerHTML = icon('gear')
    $('pause').setAttribute('aria-label', 'Cài đặt')
    rosterKey = ''
    shareLink()
    bind('leave', () => home())
    bind('openLobby', () => {
      $('team').hidden = !$('team').hidden
      $('openLobby').setAttribute('aria-expanded', !$('team').hidden)
    })
    bind('bigQR', () => {
      releaseInput()
      invite(hide)
    })
    bind('garage', () => {
      releaseInput()
      garage()
    })
    bind('start', () => {
      releaseInput()
      send({ cmd: 'start' })
    })
    startLoop()
  }
  const me = s.players.find((p) => p.id === id)
  const key = [
    s.mode,
    s.host,
    s.map,
    ...s.players.flatMap((p) => [p.id, p.name, p.kind, p.practice, p.away]),
  ].join('|')
  if (rosterKey === key) return
  rosterKey = key
  $('hudTank').style.backgroundPosition = spritePosition(br ? me.kind : 0)
  const online = s.players.filter((p) => !p.away).length
  setText($('warmupInfo'), 'Phòng chờ · ' + online + '/' + (br ? 10 : 4))
  $('team').innerHTML =
    '<small>' +
    modes[s.mode] +
    ' · ' +
    biome(s.map).name +
    '</small>' +
    [...s.players]
      .sort((a, b) => b.practice - a.practice)
      .map(
        (p) =>
          '<div class="slot">' +
          unitArt(br ? p.kind : p.id === id ? 0 : 1) +
          '<span>' +
          safe(p.name) +
          '</span>' +
          (p.id === s.host ? icon('crown') : '') +
          '<small>' +
          (p.away ? 'Mất mạng' : p.practice || 0) +
          '</small></div>',
      )
      .join('')
  $('garage').hidden = !br
  $('start').hidden = !host
  $('start').disabled = br && online < 2
  setText($('startLabel'), $('start').disabled ? 'Chờ thêm 1 người' : 'Bắt đầu')
  setText($('kills'), me.practice || 0)
}
function leaveWarmup() {
  $('battle').classList.remove('training')
  document.querySelector('.score i').innerHTML = icon('skull')
  $('warmupBar').hidden = true
  $('warmupBar').replaceChildren()
  $('pause').innerHTML = icon('pause-solid')
  $('pause').setAttribute('aria-label', 'Tạm dừng')
}
function shareBox() {
  return (
    '<div class="center"><canvas class="qr" id="inviteQR"></canvas><div>Mã phòng</div><div class="roomCode">' +
    code +
    '</div>' +
    act('copyInvite', 'Sao chép link', 'copy') +
    '</div>'
  )
}
function shareLink(invite = false) {
  const copy = invite ? 'copyInvite' : 'copy'
  const link = location.origin + '/?room=' + code
  const qr = qrcode(0, 'M')
  qr.addData(link)
  qr.make()
  const n = qr.getModuleCount(),
    canvas = $(invite ? 'inviteQR' : 'qr')
  canvas.width = canvas.height = (n + 8) * 6
  const g = canvas.getContext('2d')
  g.fillStyle = 'white'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#060d21'
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (qr.isDark(i, j)) g.fillRect((j + 4) * 6, (i + 4) * 6, 6, 6)
  bind(copy, async () => {
    try {
      await navigator.clipboard.writeText(link)
      if (invite && $('copyInvite')) $('copyInvite').textContent = 'Đã sao chép'
      else toast('Đã sao chép link')
    } catch {
      window.prompt('Sao chép đường dẫn', link)
    }
  })
}
const spritePosition = (i) =>
  ((i % 4) * 100) / 3 + '% ' + Math.floor(i / 4) * 50 + '%'
const unitArt = (i) =>
  '<span aria-hidden="true" class="unitArt" style="background-position:' +
  spritePosition(i) +
  '"></span>'

function garage() {
  const me = s.players.find((p) => p.id === id)
  let kind = me.kind ?? 0
  const hpScale = (s.hp || 5) / 5
  modal(
    'garage',
    'Chọn chiến xa',
    '<div class="fleet">' +
      fleet
        .map(
          (u, i) =>
            '<button class="option" id="unit' +
            i +
            '">' +
            unitArt(i) +
            u.name +
            '</button>',
        )
        .join('') +
      '</div><div class="spec" id="spec"></div>' +
      act('choose', 'Xác nhận xe', 'check', true),
    hide,
    true,
  )
  function select(i) {
    kind = i
    const u = fleet[i]
    fleet.forEach((_, j) => $('unit' + j).classList.toggle('active', i === j))
    $('spec').innerHTML =
      '<div class="heroUnit">' +
      unitArt(i) +
      '</div><div><strong>' +
      u.name +
      ' · ' +
      u.skill +
      ' · ' +
      u.cd +
      's</strong><p>' +
      u.desc +
      '</p><div class="row">' +
      ['Giáp', 'Ô/giây', 'Đạn/giây', 'Sát thương']
        .map(
          (v, j) =>
            '<div><b>' +
            [
              Math.round(u.h * hpScale),
              u.speed,
              (30 / u.reload).toFixed(1),
              u.dmg,
            ][j] +
            '</b><br>' +
            v +
            '</div>',
        )
        .join('') +
      '</div></div>'
  }
  fleet.forEach((_, i) => bind('unit' + i, () => select(i)))
  select(kind)
  bind('choose', () => {
    send({ cmd: 'choose', kind })
    hide()
  })
}

function play() {
  sound.setScene(s.map)
  hide()
  resetInput()
  lastDelayNum = 0
  fightBannerUntil = 0
  $('home').hidden = $('scene').hidden = $('sparks').hidden = true
  $('battle').hidden = false
  leaveWarmup()
  $('ping').hidden = $('share').hidden = !!local || s.mode === 2
  $('hudTank').style.backgroundPosition = spritePosition(
    s.mode === 2 ? s.players.find((p) => p.id === id).kind : 0,
  )
  ready.then(() => {
    if (s) {
      render()
      startLoop()
    }
  })
}
function releaseInput() {
  resetInput()
  if (s?.run || s?.warmup) send({})
}
function resetInput() {
  for (const pad of [$('move'), $('aim')]) {
    if (pad.pointer != null && pad.hasPointerCapture(pad.pointer))
      pad.releasePointerCapture(pad.pointer)
    centerPad(pad)
  }
  if (fieldPointer != null && c.hasPointerCapture(fieldPointer))
    c.releasePointerCapture(fieldPointer)
  cursor = fieldPointer = null
  trimMode = false
  arrowChangeAt = practiceTapUntil = pulseUntil = 0
  aim.reset()
  aim.directional = false
  x = y = 0
  firing = false
  keys.clear()
  lastAim = -Infinity
  prev = ''
}
function paused() {
  if (s.pause) sound.suspend(true)
  const host = s.host === id
  modal(
    'pause',
    s.pause ? 'Tạm dừng' : 'Trận đang chạy',
    '<p>' +
      modes[s.mode] +
      ' · ' +
      biome(s.map).name +
      (s.seed ? ' · Seed ' + safe(s.seed) : '') +
      ' · ' +
      (s.mode === 2 ? '2–10 người' : levels[s.level]) +
      '</p>' +
      (host || !s.pause
        ? act('resume', 'Tiếp tục', 'play', true)
        : '<p>Đang chờ chủ phòng tiếp tục…</p>') +
      (!local && s.mode !== 2 ? act('invite', 'Mời bạn', 'qr-code') : '') +
      act('opts', 'Cài đặt', 'gear') +
      act('leave', local ? 'Về màn hình chính' : 'Rời phòng', 'arrow-left'),
    host || !s.pause ? resume : null,
  )
  function resume() {
    if (host && s.pause) {
      send({ cmd: 'pause', value: false })
      if (!local) return
    }
    hide()
    startLoop()
  }
  if ($('resume')) bind('resume', resume)
  if (!local) bind('invite', () => invite(paused))
  bind('opts', () => settings(paused))
  bind('leave', () => home())
}
function pause() {
  if (s?.warmup) {
    releaseInput()
    settings()
    return
  }
  if (!s?.run || s.end || s.pick) return
  resetInput()
  send({})
  if (s.host === id && !s.pause) {
    send({ cmd: 'pause', value: true })
    if (!local) return
  }
  paused()
}
bind('pause', pause)
function invite(back) {
  modal('invite', 'Mời bạn', shareBox(), back)
  shareLink(true)
}
bind('share', () => {
  resetInput()
  send({})
  invite(hide)
})

function finish() {
  stopLoop()
  $('countdown').hidden = true
  const host = s.host === id
  const isBR = s.mode === 2
  const won = isBR ? s.winner === id : s.end === 'won'
  const drawMatch = isBR && s.winner === -1
  const me = s.players.find((p) => p.id === id)
  const champ = isBR
    ? s.players.find((p) => p.id === s.winner) || { name: s.champion, kind: 0 }
    : null
  const rankList = isBR ? [...(s.placements || [])].reverse().slice(0, 6) : []
  const myRank = isBR
    ? Math.max(
        1,
        [...(s.placements || [])].reverse().findIndex((p) => p.id === id) + 1,
      )
    : 0
  const env = biome(s.map)
  const title = isBR
    ? won
      ? 'CHIẾN THẮNG TUYỆT ĐỐI!'
      : drawMatch
        ? 'HÒA KỊCH TÍNH'
        : safe(champ.name) + ' VÔ ĐỊCH!'
    : won
      ? 'CHIẾN THẮNG!'
      : 'TRẬN ĐẤU KẾT THÚC'

  modal(
    'end',
    title,
    '<div class="victoryHero ' +
      (won ? 'isWin' : 'isLose') +
      '">' +
      '<div class="victoryEmblem">' +
      icon(won ? 'trophy' : isBR ? 'crown' : 'skull') +
      '</div>' +
      '<div class="victoryTitle">' +
      (won
        ? 'BẠN LÀ NGƯỜI CHIẾN THẮNG'
        : isBR
          ? 'HẠNG #' + myRank + ' / ' + s.players.length
          : 'ĐẠT TỚI ĐỢT ' + s.wave) +
      '</div>' +
      '<div class="victorySub">' +
      env.name +
      ' · ' +
      modes[s.mode] +
      (s.seed ? ' · Seed: ' + safe(s.seed) : '') +
      '</div>' +
      '</div>' +
      '<div class="statGrid">' +
      '<div class="statCard"><span>' +
      icon('flag') +
      (isBR ? 'Xếp hạng' : 'Đợt') +
      '</span><b>' +
      (isBR ? '#' + myRank : s.wave + (s.mode ? '' : '/5')) +
      '</b></div>' +
      '<div class="statCard"><span>' +
      icon('skull') +
      'Hạ gục</span><b>' +
      (isBR ? (me?.kills ?? 0) : s.kills) +
      '</b></div>' +
      '<div class="statCard"><span>' +
      icon('timer') +
      'Thời gian</span><b>' +
      Math.floor(s.time / 1800) +
      ':' +
      String(Math.floor((s.time % 1800) / 30)).padStart(2, '0') +
      '</b></div>' +
      '</div>' +
      (rankList.length
        ? '<div class="board">' +
          rankList
            .map(
              (p, idx) =>
                '<div class="slot' +
                (p.id === id ? ' meSlot' : '') +
                '"><b class="rankNum">#' +
                (idx + 1) +
                '</b>' +
                unitArt(p.kind ?? 0) +
                '<span>' +
                safe(p.name) +
                (p.id === id ? ' (bạn)' : '') +
                '</span><small>' +
                p.kills +
                ' hạ gục</small></div>',
            )
            .join('') +
          '</div>'
        : '') +
      (!local ? '<p id="clock" class="center"></p>' : '') +
      '<div class="lobbyActions">' +
      act('leave', 'Về trang chủ', 'arrow-left') +
      (host
        ? act('again', isBR ? 'Về phòng chờ' : 'Chơi lại', 'reload', true)
        : '<div class="waiting">Đợi chủ phòng chơi lại…</div>') +
      '</div>',
    null,
    isBR,
  )
  sound.play(won ? 'loot' : 'skill', 0.55, 0, won ? 0.86 : 0.64)
  if (host)
    bind('again', () => {
      if (local) solo()
      else send({ cmd: isBR ? 'lobby' : 'start' })
    })
  bind('leave', () => home())
  if (!local) {
    const update = () => {
      const n = Math.max(0, Math.ceil((s.expires - Date.now()) / 1000))
      const el = $('clock')
      if (el)
        el.textContent =
          'Phòng sẽ tự dọn sau ' +
          Math.floor(n / 60) +
          ':' +
          String(n % 60).padStart(2, '0') +
          '.'
    }
    update()
    countdown = setInterval(update, 1000)
  }
}

function upgrade() {
  stopLoop()
  const p = s.players[0]
  const choices = [
    'Giáp tối đa +2',
    p.rate < 5 ? 'Tăng tốc bắn' : '',
    p.speed < 6 ? 'Tăng tốc di chuyển' : '',
    'Sửa chữa toàn bộ',
  ]
  modal(
    'pick',
    'Hoàn thành đợt ' + s.wave,
    '<p>Chọn nâng cấp</p>' +
      choices
        .map((n, i) =>
          n
            ? act('up' + i, n, ['shield', 'target', 'zap', 'heart'][i], !i)
            : '',
        )
        .join('') +
      act('leave', 'Về màn hình chính', 'arrow-left'),
    null,
  )
  choices.forEach((n, i) => {
    if (n)
      bind('up' + i, () => {
        send({ cmd: 'upgrade', i })
        hide()
        startLoop()
      })
  })
  bind('leave', () => home())
}

let loaded = false
const setText = (el, val) => {
  const str = String(val)
  if (el && el.textContent !== str) el.textContent = str
}
let lastHp = '',
  lastTitle = ''
ready
  .then(() => (loaded = true))
  .catch(() => toast('Không tải được hình ảnh. Vui lòng tải lại.'))

function updateCountdown() {
  const el = $('countdown')
  if (!s.run || s.end || s.pause) {
    el.hidden = true
    return
  }
  if (s.delay > 0) {
    el.hidden = false
    if (s.mode === 2 && s.delay > 90) {
      el.className = 'dropCallout'
      setText(el, 'THẢ DÙ')
      lastDelayNum = 4
    } else {
      const n = Math.min(3, Math.ceil(s.delay / 30))
      el.className = 'countNum'
      setText(el, String(n))
      if (n !== lastDelayNum) {
        lastDelayNum = n
        sound.play('impact', 0.48, 0, 1.3)
      }
    }
  } else if (lastDelayNum > 0) {
    lastDelayNum = 0
    fightBannerUntil = performance.now() + 580
    el.hidden = false
    el.className = 'fightCallout'
    setText(el, 'CHIẾN ĐẤU!')
    sound.play('skill', 0.34, 0, 1.4)
  }
}

function skillButton(me) {
  const u = fleet[me.kind]
  const skillDisabled = !!(me.cd || !me.h || s.delay)
  if ($('skill').disabled !== skillDisabled) $('skill').disabled = skillDisabled
  setText(
    $('skill'),
    (me.cd ? Math.ceil(me.cd / 30) + 's · ' : cfg.pads ? '' : 'Q · ') + u.skill,
  )
  if (lastTitle !== u.desc) {
    lastTitle = u.desc
    $('skill').title = u.desc
  }
}
function updateHUD() {
  if (!s || $('battle').hidden) return
  const me = s.players.find((p) => p.id === id)
  sound.update(s, id)
  const hpPct = ((me?.h || 0) * 100) / (me?.max || 1) + '%'
  if (hpPct !== lastHp) {
    lastHp = hpPct
    $('hud').style.setProperty('--health', hpPct)
  }
  setText($('hp'), (me?.h || 0) + '/' + (me?.max || 5))
  if (!s.run && !s.end) {
    setText($('stage'), biome(s.map).name)
    setText($('kills'), me?.practice || 0)
    setText($('notice'), '')
    $('base').hidden = true
    $('boost').hidden = true
    $('br').hidden = s.mode !== 2
    $('radar').hidden = true
    $('cards').hidden = true
    setText($('effects'), me?.cd > 80 ? fleet[me.kind].skill : '')
    if (s.mode === 2) skillButton(me)
    return
  }
  if (!$('ping').hidden) {
    const wait = !!(me?.ping || !me?.h || s.delay)
    if ($('ping').disabled !== wait) $('ping').disabled = wait
  }
  $('radar').hidden = false
  setText($('stage'), 'Đợt ' + s.wave + (s.mode ? '' : ' / 5'))
  setText($('kills'), s.kills)
  setText(
    $('notice'),
    s.delay
      ? ''
      : s.flare > 0
        ? 'Đang thả tiếp tế'
        : !me?.h
          ? 'Hồi sinh đợt sau'
          : '',
  )
  $('base').hidden = !s.base
  if (s.base) setText($('baseHP'), s.base.h + '/8')
  $('boost').hidden = !me?.h || (!me?.rapid && !me?.shield)
  if (!$('boost').hidden)
    setText(
      $('boost'),
      me?.rapid
        ? 'Liên thanh ' + Math.ceil(me.rapid / 30) + 's'
        : 'Khiên ' + Math.ceil((me?.shield || 0) / 30) + 's',
    )
  $('br').hidden = s.mode !== 2
  if (s.mode === 2) {
    const zx = s.zoneX ?? BR_CENTER.x,
      zy = s.zoneY ?? BR_CENTER.y,
      outside = Math.hypot(me.x - zx, me.y - zy) > s.radius
    setText(
      $('stage'),
      s.alive +
        ' còn lại · ' +
        (s.time >= 6750
          ? 'Bo cuối'
          : (s.time % 1350 < 450 ? 'Bo sau ' : 'Bo thu ') +
            Math.ceil(
              ((s.time % 1350 < 450 ? 450 : 1350) - (s.time % 1350)) / 30,
            ) +
            's'),
    )
    setText($('kills'), me.kills)
    setText(
      $('notice'),
      s.delay
        ? ''
        : s.flare > 0
          ? 'Đang thả tiếp tế'
          : !me.h
            ? 'Đã bị loại · Đang xem'
            : outside
              ? 'Ngoài bo! Vào vùng sáng'
              : '',
    )
    $('boost').hidden = true
    skillButton(me)
    setText(
      $('effects'),
      Object.entries({
        hidden: 'Ẩn',
        slow: 'Chậm',
        jam: 'Kẹt đạn',
        blind: 'Nhiễu mắt',
        fragile: 'Giáp vỡ',
        marked: 'Lộ diện',
        shield: 'Khiên',
        boost: 'Tốc độ',
        haste: 'Liên thanh',
        overcharge: 'Đạn mạnh',
        vamp: 'Hút giáp',
        scan: 'Ra đa',
        armor: 'Giảm đòn',
      })
        .filter(([k]) => me[k])
        .map(
          ([k, v]) =>
            v + (k === 'hidden' ? '' : ' ' + Math.ceil(me[k] / 30) + 's'),
        )
        .join(' · '),
    )
    $('cards').hidden = !me.card || !me.h
    if (me.card)
      setText($('seconds'), 'Chọn thẻ · ' + Math.ceil(me.card / 30) + 's')
  }
  updateCountdown()
  if (s.end) {
    if (view !== 'end') finish()
    return
  }
  if (s.pick) {
    if (view !== 'pick') upgrade()
    return
  }
  if (s.pause) {
    if (!['pause', 'options', 'invite'].includes(view)) paused()
    return
  }
  if (s.flare === 179) sound.play('loot', 0.5)
}

function render() {
  if (!s || $('battle').hidden) return
  updateHUD()
  if (loaded && !raf && !rotate.open) draw(c, s, id, cfg.fx, cfg.zoom, aim)
  if ((s.run || s.warmup) && !s.pause && !s.pick && !s.end && !document.hidden)
    startLoop()
  else stopLoop()
}

const key = (k) => +keys.has(k)
const arrows = () => [
  key('ArrowRight') - key('ArrowLeft'),
  key('ArrowDown') - key('ArrowUp'),
]
let lastAim = -Infinity,
  lastX,
  lastY,
  lastFire
let fieldPointer = null,
  cursor = null,
  trimMode = false,
  arrowChangeAt = 0
let practiceTapUntil = 0,
  pulseUntil = 0

function canAim() {
  return (s?.run || s?.warmup) && !s.pause && !s.pick && !view && !rotate.open
}
function tap() {
  if (s.warmup) practiceTapUntil = performance.now() + 240
}
function keyAim() {
  const [dx, dy] = arrows()
  if (!dx && !dy) return
  cursor = null
  aim.directional = true
  if (!trimMode) aim.point(Math.atan2(dy, dx))
}

function input(dt) {
  if (!canAim()) return
  const now = performance.now()
  const [dx, dy] = arrows()
  const me = s.players.find((p) => p.id === id)
  if (!me?.h) return
  if (dx || dy) {
    // Let the two keys of a diagonal go a few milliseconds apart.
    if (now >= arrowChangeAt) keyAim()
  } else if (cursor) {
    const angle = direction(me, cursor)
    if (angle != null) aim.point(angle)
  }
  aim.advance(me.a, dt, cfg.sensitivity / 100, trimMode ? dx : 0)
  // A quick touch can start and finish between two frames. Keep one practice
  // shot queued until the gun has reached its new heading.
  if (now < practiceTapUntil && aim.aligned) {
    // Cover at least one 30 Hz server tick even for an instantaneous tap.
    pulseUntil = now + 55
    practiceTapUntil = 0
  }
  const held = firing || !!dx || !!dy || key('Space') > 0
  const yaw = aim.yaw
  const data = {
    x: x || key('KeyD') - key('KeyA'),
    y: y || key('KeyS') - key('KeyW'),
    a: yaw == null ? null : Math.round(yaw * 1000) / 1000,
    fire: now < pulseUntil || (held && now >= practiceTapUntil),
  }
  // Coalesce high-refresh pointer movement; key releases always go through.
  if (
    !local &&
    now - lastAim < 27 &&
    data.x === lastX &&
    data.y === lastY &&
    data.fire === lastFire
  )
    return
  const str = JSON.stringify(data)
  if (str !== prev) {
    lastAim = now
    lastX = data.x
    lastY = data.y
    lastFire = data.fire
    send(data)
    prev = str
  }
}

bind('ping', () => send({ cmd: 'ping' }))
bind('skill', () => send({ cmd: 'skill' }))
cards.forEach((v, i) => {
  const button = document.createElement('button')
  const [gain, cost] = v.split(' + ')
  button.innerHTML =
    '<b>' + (i + 1) + '</b><span>' + gain + '<small>' + cost + '</small></span>'
  button.onclick = () => send({ cmd: 'card', i })
  $('cards').append(button)
})
onkeydown = (e) => {
  if (rotate.open) return
  sound.resume()
  if (panel.open) {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT')
      ($('go') || $('ok'))?.click()
    return
  }
  if (!s || (!s.run && !s.warmup)) return
  if (e.code === 'KeyV' && !e.repeat && !$('ping').hidden) send({ cmd: 'ping' })
  if (s.mode === 2 && (s.run || s.warmup) && !e.repeat) {
    if (e.code === 'KeyQ') send({ cmd: 'skill' })
    if (/^Digit[123]$/.test(e.code)) send({ cmd: 'card', i: +e.key - 1 })
  }
  if (e.key === 'Escape' && !e.repeat) {
    e.preventDefault()
    pause()
    return
  }
  if (/Arrow|Space/.test(e.code)) e.preventDefault()
  keys.add(e.code)
  if (!e.repeat && canAim() && /Arrow|Space/.test(e.code)) {
    if (e.code !== 'Space') {
      trimMode = e.shiftKey && /Left|Right/.test(e.code)
      arrowChangeAt = 0
      keyAim()
      if (trimMode) {
        // Even a very short keypress between two renders nudges the gun.
        const me = s.players.find((p) => p.id === id)
        if (me?.h) aim.advance(me.a, 1 / 48, cfg.sensitivity / 100, arrows()[0])
      }
    }
    tap()
  }
}
onkeyup = (e) => {
  keys.delete(e.code)
  if (e.code.startsWith('Arrow')) {
    if (!arrows().some(Boolean)) trimMode = false
    arrowChangeAt = performance.now() + 42
  }
}
onblur = () => {
  resetInput()
  if (s?.run || s?.warmup) send({})
}
document.onvisibilitychange = () => {
  sound.visibility(document.hidden || rotate.open)
  if (document.hidden) {
    releaseInput()
    stopLoop()
    if (local && !view) pause()
  } else if (s && (s.run || s.warmup) && !s.pause && !s.end && !s.pick) {
    startLoop()
  }
}
function trackPointer(e) {
  if (!canAim() || $('aim').pointer != null) return
  if (
    fieldPointer != null
      ? fieldPointer !== e.pointerId
      : e.pointerType === 'touch'
  )
    return
  const r = c.getBoundingClientRect()
  if (!r.width || !r.height) return
  cursor = {
    x: (e.clientX - r.left) / r.width,
    y: (e.clientY - r.top) / r.height,
  }
  aim.directional = e.pointerType === 'touch'
  const me = s.players.find((p) => p.id === id)
  const angle = me && direction(me, cursor)
  if (angle != null) aim.point(angle)
}
c.onpointermove = trackPointer
c.onpointerdown = (e) => {
  if (
    !canAim() ||
    e.button !== 0 ||
    fieldPointer != null ||
    $('aim').pointer != null
  )
    return
  fieldPointer = e.pointerId
  c.setPointerCapture(fieldPointer)
  trackPointer(e)
  firing = true
  tap()
}
c.onpointerleave = () => {
  if (fieldPointer == null) cursor = null
}
c.onpointerup =
  c.onpointercancel =
  c.onlostpointercapture =
    (e) => {
      if (e.pointerId !== fieldPointer) return
      fieldPointer = null
      firing = false
      if (e.pointerType !== 'mouse' || e.type === 'pointercancel') cursor = null
      if (e.type === 'pointercancel') practiceTapUntil = 0
    }

function centerPad(pad) {
  pad.pointer = null
  pad.firstElementChild.style.transform = ''
  pad.classList.remove('engaged')
  if (pad.id === 'move') x = y = 0
  else {
    aim.stickActive = false
    firing = false
  }
}
for (const pad of [$('move'), $('aim')]) {
  pad.onpointerdown = (e) => {
    if (
      !canAim() ||
      e.button !== 0 ||
      pad.pointer != null ||
      (pad.id === 'aim' && fieldPointer != null)
    )
      return
    pad.pointer = e.pointerId
    pad.setPointerCapture(e.pointerId)
    pad.bounds = pad.getBoundingClientRect()
    if (pad.id === 'aim') {
      cursor = null
      aim.directional = true
    }
    pad.onpointermove(e)
  }
  pad.onpointermove = (e) => {
    if (pad.pointer !== e.pointerId) return
    const r = pad.bounds,
      dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2,
      d = Math.hypot(dx, dy),
      q = Math.min(1, (r.width * 0.29) / Math.max(d, 1))
    pad.firstElementChild.style.transform =
      'translate3d(' + dx * q + 'px,' + dy * q + 'px,0)'
    if (pad.id === 'move') {
      x = Math.abs(dx) > Math.max(6, d * 0.38) ? Math.sign(dx) : 0
      y = Math.abs(dy) > Math.max(6, d * 0.38) ? Math.sign(dy) : 0
    } else {
      aim.stick(dx, dy, r.width)
      // Landing a thumb on the centre should not shoot in the old direction.
      if (aim.stickActive && !firing) {
        firing = true
        tap()
      }
      pad.classList.toggle('engaged', aim.stickActive)
      if (aim.stickActive)
        pad.style.setProperty('--heading', aim.target + 'rad')
    }
  }
  pad.onpointerup =
    pad.onpointercancel =
    pad.onlostpointercapture =
      (e) => {
        if (pad.pointer !== e.pointerId) return
        if (pad.id === 'aim') {
          if (e.type === 'pointerup' && !firing && canAim()) tap()
          if (e.type === 'pointercancel') practiceTapUntil = 0
        }
        centerPad(pad)
      }
}

onresize = () => {
  if (s && loaded && !rotate.open) draw(c, s, id, cfg.fx, cfg.zoom, aim)
}
const room = new URLSearchParams(location.search).get('room')?.toUpperCase()
const savedSeat = readSeat('sessionStorage')
offerReturn()
if (savedSeat && (!room || room === savedSeat.room)) {
  history.replaceState(null, '', '/')
  recover(savedSeat)
} else if (room) {
  history.replaceState(null, '', '/')
  entry(/^[A-Z2-9]{6}$/.test(room) ? room : '')
}
checkRotation()
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('/sw.js')
    .catch(() => toast('Chưa lưu được bản ngoại tuyến.'))
