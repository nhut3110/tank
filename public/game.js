import { fleet, cards } from './royale.mjs'
import { join, tick } from './core.mjs'
import { ready, draw, preview, direction } from './render.mjs'
import icon from './icons.mjs'
import qrcode from './qrcode.mjs'

const $ = (id) => document.getElementById(id),
  panel = $('panel'),
  c = $('field')
const names = ['Rừng thông', 'Hẻm đá đỏ', 'Hồ băng'],
  levels = ['Dễ', 'Thường', 'Khó'],
  modes = ['Phòng thủ', 'Sinh tồn', 'Battle Royale']
const origin =
  location.hostname === 'tank.mndp.cloud' ||
  location.hostname.endsWith('.vercel.app')
    ? 'https://tank-front.vominhnhut31102002.workers.dev'
    : location.origin
const cfg = {
  name: 'Chỉ huy',
  volume: 45,
  mute: false,
  fx: true,
  pads: matchMedia('(pointer:coarse)').matches,
  map: 0,
  mode: 0,
  level: 1,
}
try {
  Object.assign(cfg, JSON.parse(localStorage.getItem('tank-options-v2')))
} catch {}
let s,
  id,
  local,
  ws,
  code = '',
  view = '',
  ac,
  prev = '',
  a = null,
  x = 0,
  y = 0,
  keys = new Set(),
  toastTimer,
  countdown,
  token = 0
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
const bind = (id, fn) => ($(id).onclick = fn)
const template = () =>
  '<label for="nickname">Tên chỉ huy</label><input id="nickname" maxlength="16" value="' +
  safe(cfg.name) +
  '" autocomplete="off">'
function saveName() {
  cfg.name =
    $('nickname')
      .value.replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '')
      .trim() || 'Chỉ huy'
  save()
  if (s) send({ cmd: 'name', name: cfg.name })
}
function save() {
  try {
    localStorage.setItem('tank-options-v2', JSON.stringify(cfg))
  } catch {}
  $('nick').textContent = cfg.name
  $('audio').innerHTML = icon(cfg.mute || !cfg.volume ? 'volume-x' : 'volume-3')
  $('pad').hidden = !cfg.pads
  $('sparks').hidden = !cfg.fx || !$('battle').hidden
}
function audio() {
  if (!window.AudioContext) return
  ac ??= new AudioContext()
  if (ac.state === 'suspended') ac.resume().catch(() => {})
}
function beep(f = 510, d = 0.08, power = 0.16) {
  if (!ac || cfg.mute || !cfg.volume || ac.state !== 'running') return
  const o = ac.createOscillator(),
    v = ac.createGain(),
    t = ac.currentTime
  o.type = 'triangle'
  o.frequency.value = f
  o.frequency.exponentialRampToValueAtTime(f * 0.22, t + d)
  v.gain.value = (power * cfg.volume) / 100
  v.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(v).connect(ac.destination)
  o.start()
  o.stop(t + d)
}
document.addEventListener('pointerdown', audio)
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) beep()
})
function hide() {
  panel.close()
  view = ''
  clearInterval(countdown)
  panel.innerHTML = ''
}
function modal(page, title, body, close = hide, wide = false) {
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
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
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
for (let i = 0; i < 32; i++) {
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
  modal(
    'options',
    'Cài đặt',
    template() +
      '<br><br><div class="line"><label for="volume">Âm thanh</label><input id="volume" type="range" value="' +
      (cfg.mute ? 0 : cfg.volume) +
      '"><output id="vol"></output></div>' +
      '<div class="line"><label for="fx">Hiệu ứng & rung màn hình</label><input id="fx" type="checkbox"></div><div class="line"><label for="pads">Cần điều khiển cảm ứng</label><input id="pads" type="checkbox"></div><p>Xe tự bắn theo hướng nòng pháo. Các cài đặt được lưu trên thiết bị này.</p>' +
      act('ok', 'Lưu cài đặt', 'check', true),
    back,
  )
  $('vol').value = $('volume').value + '%'
  $('volume').oninput = (e) => ($('vol').value = e.target.value + '%')
  for (let k of ['fx', 'pads']) $(k).checked = cfg[k]
  bind('ok', () => {
    cfg.volume = +$('volume').value
    cfg.mute = !cfg.volume
    cfg.fx = $('fx').checked
    cfg.pads = $('pads').checked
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
 <p><strong>Máy tính</strong> · Lái xe bằng WASD, xoay pháo bằng phím mũi tên hoặc chuột. Giữ hai phím để ngắm chéo. Nhấn Esc để mở menu.</p>
 <p><strong>Điện thoại</strong> · Xoay ngang để nhìn rõ hơn. Cần trái di chuyển, cần phải ngắm. Xe tự bắn cả khi thả tay.</p>
 <p><strong>Phòng thủ</strong> · Giữ căn cứ xanh trong 5 đợt. Xe đỏ có sừng chuyên công thành. Tia đỏ báo địch sắp bắn. Đạn xuyên mặt nước nhưng bị đá và thép chặn.</p>
 <p><strong>Sinh tồn</strong> · Không có căn cứ. Trụ càng lâu càng tốt. Chơi đơn được chọn nâng cấp sau mỗi đợt.</p>
 <p><strong>Tiếp tế</strong> · Kiện xanh lá hồi giáp, thẻ sét giúp bắn nhanh, quả cầu xanh dương tạo khiên. Đồng đội hồi sinh ở đợt tiếp theo.</p>
 <p><strong>Battle Royale</strong> · Bấm Q để dùng kỹ năng. Bụi rậm che xe với đối thủ cách hơn 3 ô. Rương đỏ có thể gây bất lợi. Kiện thả dù hồi giáp và tạo khiên. Nhấn 1–3 để chọn thẻ tím.</p>
 <p><strong>Chơi cùng bạn</strong> · Tạo phòng rồi chia sẻ mã, link hoặc QR. Chủ phòng bắt đầu và tạm dừng trận.</p>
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
      '</div><p id="mission"></p><div class="eyebrow">Chiến trường</div><div class="row">' +
      names
        .map(
          (n, i) =>
            '<button class="map" data-key="map" data-v="' +
            i +
            '"><canvas id="preview' +
            i +
            '"></canvas>' +
            n +
            '</button>',
        )
        .join('') +
      '</div><div id="levelTitle" class="eyebrow">Độ khó</div><div class="row">' +
      levels.map((n, i) => choice('level', i, n)).join('') +
      '</div>' +
      (online ? template() : '') +
      act(
        'go',
        online ? 'Tạo phòng chờ' : 'Xuất trận',
        online ? 'users' : 'play',
        true,
      ),
    hide,
    true,
  )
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
    const needsPreview = mission.dataset.mode !== String(cfg.mode)
    mission.dataset.mode = cfg.mode
    $('mission').textContent =
      (cfg.mode
        ? 'Không có căn cứ. Chống lại các đợt xe tăng vô hạn.'
        : 'Bảo vệ căn cứ qua 5 đợt tấn công.') +
      (online ? ' Tối đa 4 người.' : ' Chọn nâng cấp sau mỗi đợt.')
    $('levelTitle').hidden = $('levelTitle').nextElementSibling.hidden =
      cfg.mode === 2
    if (cfg.mode === 2)
      mission.textContent =
        '2–10 người · Chọn xe ở phòng chờ, né vòng bo và là người cuối cùng sống sót.'
    if (needsPreview)
      ready.then(() => {
        if (view === 'config')
          names.forEach((_, i) => preview($('preview' + i), i, cfg.mode))
      })
  }
  refresh()
  bind('go', () => {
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
function entry(value = '') {
  modal(
    'enter',
    'Vào phòng',
    template() +
      '<label for="code">Mã phòng · 6 ký tự</label><input id="code" autocomplete="off" placeholder="ABC234" maxlength="6" value="' +
      safe(value) +
      '"><p id="invalid"></p>' +
      act('go', 'Tham gia', 'login', true),
  )
  const codebox = $('code')
  codebox.oninput = () => {
    codebox.value = codebox.value.toUpperCase().replace(/[^A-Z2-9]/g, '')
  }
  bind('go', () => {
    const key = codebox.value.trim().toUpperCase()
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
  send({ cmd: 'config', level: cfg.level, map: cfg.map, mode: cfg.mode })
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
function home(message = '') {
  token++
  ws?.close()
  local = ws = s = null
  code = ''
  resetInput()
  hide()
  $('home').hidden = false
  $('scene').hidden = false
  $('sparks').hidden = !cfg.fx
  $('battle').hidden = true
  history.replaceState(null, '', '/')
  if (message) toast(message)
}
function connect(room, create = false) {
  if (!navigator.onLine) {
    home('Đang ngoại tuyến. Bạn vẫn có thể chơi đơn.')
    return
  }
  code = room
  modal('wait', 'Đang kết nối…', '<p>Phòng ' + room + '</p>', () => home())
  const self = ++token
  ws = new WebSocket(
    origin.replace(/^http/, 'ws') +
      '/room/' +
      room +
      (create ? '?create=1' : ''),
  )
  const timeout = setTimeout(() => {
    if (self === token && !s) home('Không kết nối được máy chủ.')
  }, 12000)
  ws.onmessage = (e) => {
    if (self !== token) return
    const state = JSON.parse(e.data)
    if (state.id != null) {
      id = state.id
      send({ cmd: 'name', name: cfg.name })
      if (create) options()
      return
    }
    clearTimeout(timeout)
    const old = s
    state.walls ??= old?.walls
    state.bushes ??= old?.bushes
    s = state
    if (!s.run && !s.end) {
      if (view !== 'garage') lobby()
      return
    }
    if (!old?.run && s.run) play()
    if (old?.host !== s.host && (s.pause || s.end)) view = ''
    if (!old?.pause && s.pause && view === 'pause') view = ''
    if (old?.pause && !s.pause && ['pause', 'options', 'invite'].includes(view))
      hide()
    render()
  }
  ws.onclose = (e) => {
    clearTimeout(timeout)
    if (self !== token) return
    home(
      {
        4001: 'Phòng đã đầy.',
        4006: 'Trận Battle Royale đã bắt đầu.',
        4002: 'Không tìm thấy phòng hoặc mã đã hết hạn.',
        4003: 'Trận đấu đã kết thúc.',
        4004: 'Mã phòng vừa được sử dụng. Hãy tạo lại.',
        4005: 'Phòng đã được dọn sau 10 phút.',
      }[e.code] || 'Mất kết nối với phòng.',
    )
  }
}
function shareBox() {
  return (
    '<div class="center"><canvas class="qr" id="qr"></canvas><div>Mã phòng</div><div class="roomCode">' +
    code +
    '</div>' +
    act('copy', 'Sao chép link', 'copy') +
    '</div>'
  )
}
function shareLink() {
  const link = location.origin + '/?room=' + code
  const qr = qrcode(0, 'M')
  qr.addData(link)
  qr.make()
  const n = qr.getModuleCount(),
    canvas = $('qr')
  canvas.width = canvas.height = (n + 8) * 6
  const g = canvas.getContext('2d')
  g.fillStyle = 'white'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#060d21'
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (qr.isDark(i, j)) g.fillRect((j + 4) * 6, (i + 4) * 6, 6, 6)
  bind('copy', async () => {
    try {
      await navigator.clipboard.writeText(link)
      $('copy').textContent = 'Đã sao chép'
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
    lobby,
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
            [u.h, u.speed, (30 / u.reload).toFixed(1), u.dmg][j] +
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
    lobby()
  })
}
function lobby() {
  $('battle').hidden = true
  $('home').hidden = false
  $('scene').hidden = false
  const br = s.mode === 2,
    cap = br ? 10 : 4,
    me = s.players.find((p) => p.id === id)

  const host = id === s.host
  modal(
    'lobby',
    'Phòng chờ · ' + s.players.length + '/' + cap,
    '<div class="lobby"><div><div class="location terrain' +
      s.map +
      '"><strong>' +
      names[s.map] +
      '</strong><span>' +
      modes[s.mode] +
      ' · ' +
      (br ? '2–10 người' : levels[s.level]) +
      '</span></div>' +
      '<div class="roster">' +
      s.players
        .map(
          (p) =>
            '<div class="slot">' +
            unitArt(br ? p.kind : p.id === id ? 0 : 1) +
            '<span>' +
            safe(p.name) +
            (p.id === id ? ' (bạn)' : '') +
            '</span>' +
            (p.id === s.host
              ? '<i title="Chủ phòng">' + icon('crown') + '</i>'
              : '') +
            (br ? '<small>' + fleet[p.kind].name + '</small>' : '') +
            '</div>',
        )
        .join('') +
      (s.players.length < cap
        ? '<div class="slot empty">' +
          icon('user-plus') +
          'Mời thêm bạn bằng mã hoặc QR</div>'
        : '') +
      '</div></div>' +
      shareBox() +
      '</div>' +
      (br
        ? '<p class="hint">Ẩn trong bụi rậm để phục kích. Dùng kỹ năng bằng phím Q hoặc nút trên màn hình.</p>'
        : '') +
      '<div class="lobbyActions">' +
      act('leave', 'Rời phòng', 'arrow-left') +
      (br ? act('garage', 'Đổi xe', 'warehouse') : '') +
      (host
        ? act('start', 'Bắt đầu trận', 'play', true)
        : '<div class="waiting">Đợi chủ phòng bắt đầu…</div>') +
      '</div>',
    () => home(),
    true,
  )
  shareLink()
  bind('leave', () => home())
  if (br) {
    panel.classList.add('brLobby')
    bind('garage', garage)
    if (host && s.players.length < 2) {
      $('start').disabled = true
      $('start').textContent = 'Cần ít nhất 2 người'
    }
  } else panel.classList.remove('brLobby')
  if (host) bind('start', () => send({ cmd: 'start' }))
}
function play() {
  hide()
  resetInput()
  $('home').hidden = $('scene').hidden = $('sparks').hidden = true
  $('battle').hidden = false
  $('share').hidden = !!local || s.mode === 2
  $('hudTank').style.backgroundPosition = spritePosition(
    s.mode === 2 ? s.players.find((p) => p.id === id).kind : 0,
  )
  ready.then(() => {
    if (s) render()
  })
}
function resetInput() {
  x = y = 0
  a = null
  keys.clear()
  prev = ''
}
function paused() {
  const host = s.host === id
  modal(
    'pause',
    s.pause ? 'Tạm dừng' : 'Trận đang chạy',
    '<p>' +
      modes[s.mode] +
      ' · ' +
      names[s.map] +
      ' · ' +
      (s.mode === 2 ? '2–10 người' : levels[s.level]) +
      '</p>' +
      (host || !s.pause
        ? act('resume', 'Tiếp tục', 'play', true)
        : '<p>Đang chờ chủ phòng tiếp tục…</p>') +
      (!local ? act('invite', 'Mời bạn', 'qr-code') : '') +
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
  }
  if ($('resume')) bind('resume', resume)
  if (!local) bind('invite', () => invite(paused))
  bind('opts', () => settings(paused))
  bind('leave', () => home())
}
function pause() {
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
  shareLink()
}
bind('share', () => {
  resetInput()
  send({})
  invite(hide)
})
function finish() {
  const host = s.host === id
  modal(
    'end',
    s.mode === 2
      ? s.winner === id
        ? 'Chiến thắng!'
        : s.winner === -1
          ? 'Hòa'
          : safe(s.players.find((p) => p.id === s.winner)?.name || s.champion) +
            ' thắng!'
      : s.end === 'won'
        ? 'Chiến thắng!'
        : 'Trận đấu kết thúc',
    '<p>' +
      names[s.map] +
      ' · ' +
      modes[s.mode] +
      ' · ' +
      (s.mode === 2 ? '2–10 người' : levels[s.level]) +
      '</p><div class="row"><div class="slot">' +
      icon('flag') +
      (s.mode === 2 ? 'Đấu đơn' : 'Đợt ' + s.wave) +
      '</div><div class="slot">' +
      icon('skull') +
      (s.mode === 2 ? s.players.find((p) => p.id === id).kills : s.kills) +
      ' xe địch</div></div>' +
      (!local ? '<p id="clock"></p>' : '') +
      (host
        ? act(
            'again',
            s.mode === 2 ? 'Về phòng chờ' : 'Chơi lại',
            'reload',
            true,
          )
        : '<p>Đợi chủ phòng chơi lại hoặc rời phòng.</p>') +
      act('leave', 'Về màn hình chính', 'arrow-left'),
    null,
  )
  if (host)
    bind('again', () => {
      if (local) solo()
      else send({ cmd: s.mode === 2 ? 'lobby' : 'start' })
    })
  bind('leave', () => home())
  if (!local) {
    const update = () => {
      const n = Math.max(0, Math.ceil((s.expires - Date.now()) / 1000))
      $('clock').textContent =
        'Phòng và dữ liệu sẽ bị xóa sau ' +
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
    '<p>Chọn một nâng cấp cho đợt tiếp theo.</p>' +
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
      })
  })
  bind('leave', () => home())
}
let loaded = false
ready
  .then(() => (loaded = true))
  .catch(() => toast('Không tải được hình ảnh. Vui lòng tải lại.'))
function render() {
  if (!s || $('battle').hidden) return
  if (loaded) draw(c, s, id, cfg.fx)
  const me = s.players.find((p) => p.id === id)
  $('hud').style.setProperty(
    '--health',
    ((me?.h || 0) * 100) / (me?.max || 1) + '%',
  )
  $('hp').textContent = (me?.h || 0) + '/' + me?.max
  $('stage').textContent = 'Đợt ' + s.wave + (s.mode ? '' : ' / 5')
  $('kills').textContent = s.kills
  $('notice').textContent = s.delay
    ? 'Đợt ' + s.wave + ' · ' + modes[s.mode]
    : !me?.h
      ? 'Hồi sinh đợt sau'
      : ''
  $('base').hidden = !s.base
  $('baseHP').textContent = s.base?.h + '/8'
  $('boost').hidden = !me?.h || (!me?.rapid && !me?.shield)
  $('boost').textContent = me?.rapid
    ? 'Liên thanh ' + Math.ceil(me.rapid / 30) + 's'
    : 'Khiên ' + Math.ceil((me?.shield || 0) / 30) + 's'
  $('br').hidden = s.mode !== 2
  if (s.mode === 2) {
    const u = fleet[me.kind],
      outside = Math.hypot(me.x - 21, me.y - 13) > s.radius
    $('stage').textContent =
      s.alive +
      ' còn lại · ' +
      (s.time >= 3600
        ? 'Bo cuối'
        : (s.time % 900 < 300 ? 'Bo sau ' : 'Bo thu ') +
          Math.ceil(((s.time % 900 < 300 ? 300 : 900) - (s.time % 900)) / 30) +
          's')
    $('kills').textContent = me.kills
    $('notice').textContent = s.delay
      ? 'Battle Royale · ' + Math.ceil(s.delay / 30)
      : !me.h
        ? 'Đã bị loại · Đang xem'
        : outside
          ? 'Ngoài bo! Vào vùng sáng'
          : ''
    $('boost').hidden = true
    $('skill').disabled = !!(me.cd || !me.h || s.delay)
    $('skill').textContent =
      (me.cd ? Math.ceil(me.cd / 30) + 's · ' : cfg.pads ? '' : 'Q · ') +
      u.skill
    $('skill').title = u.desc
    $('effects').textContent = Object.entries({
      hidden: 'Ẩn',
      slow: 'Chậm',
      jam: 'Kẹt đạn',
      marked: 'Lộ diện',
      shield: 'Khiên',
      boost: 'Tốc độ',
      haste: 'Liên thanh',
      scan: 'Ra đa',
      armor: 'Giảm đòn',
    })
      .filter(([k]) => me[k])
      .map(
        ([k, v]) =>
          v + (k === 'hidden' ? '' : ' ' + Math.ceil(me[k] / 30) + 's'),
      )
      .join(' · ')
    $('cards').hidden = !me.card || !me.h
    if (me.card)
      $('seconds').textContent = 'Chọn thẻ · ' + Math.ceil(me.card / 30) + 's'
  }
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

  if (s.fx.some((f) => f.life === 10 && f.big)) beep(105, 0.32, 0.5)
  else if (me?.c === (me.rapid ? 4 : 10 - me?.rate) && !s.delay)
    beep(184, 0.074, 0.12)
}
function input() {
  if (!s?.run || s.pause || s.pick || view) return
  const key = (k) => +keys.has(k),
    dx = key('ArrowRight') - key('ArrowLeft'),
    dy = key('ArrowDown') - key('ArrowUp')
  if (dx || dy) a = Math.atan2(dy, dx)
  const data = {
    x: x || key('KeyD') - key('KeyA'),
    y: y || key('KeyS') - key('KeyW'),
    a,
  }
  let str = JSON.stringify(data)
  if (str !== prev) {
    send(data)
    prev = str
  }
}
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
  audio()
  if (panel.open) {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT')
      ($('go') || $('ok'))?.click()
    return
  }
  if (!s?.run) return
  if (s.mode === 2 && !e.repeat) {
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
}
onkeyup = (e) => keys.delete(e.code)
onblur = () => {
  resetInput()
  if (s?.run) send({})
}
document.onvisibilitychange = () => {
  if (document.hidden && local && !view) pause()
}
c.onpointermove = c.onpointerdown = (e) => {
  if (s?.run && e.pointerType !== 'touch')
    a = direction(
      c,
      s.players.find((t) => t.id === id),
      e,
    )
}
for (let pad of [$('move'), $('aim')]) {
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId)
    pad.onpointermove(e)
  }
  pad.onpointermove = (e) => {
    if (!pad.hasPointerCapture(e.pointerId)) return
    let r = pad.getBoundingClientRect(),
      dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2,
      d = Math.hypot(dx, dy),
      q = Math.min(1, (r.width * 0.3) / d)
    pad.firstChild.style.transform =
      'translate(' + dx * q + 'px,' + dy * q + 'px)'
    if (pad.id === 'move') {
      x = Math.abs(dx) > Math.max(6, d * 0.38) ? Math.sign(dx) : 0
      y = Math.abs(dy) > Math.max(6, d * 0.38) ? Math.sign(dy) : 0
    } else if (d > 5) a = Math.atan2(dy, dx)
  }
  pad.onlostpointercapture = () => {
    pad.firstChild.style.transform = ''
    if (pad.id === 'move') x = y = 0
  }
}
setInterval(() => {
  if (!s?.run || s.pause || s.pick) return
  input()
  if (local) {
    tick(local)
    render()
  }
}, 1000 / 30)
onresize = () => {
  if (s) render()
}
const room = new URLSearchParams(location.search).get('room')?.toUpperCase()
if (room) {
  history.replaceState(null, '', '/')
  entry(/^[A-Z2-9]{6}$/.test(room) ? room : '')
}
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('/sw.js')
    .catch(() => toast('Chưa lưu được bản ngoại tuyến.'))
