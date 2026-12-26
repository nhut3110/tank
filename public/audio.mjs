// The service worker holds the compressed score. Only decode the current map.
const soundtrack = ['pine', 'mesa', 'ice', 'night', 'swamp', 'lava']
const samples = [
  'engine',
  'rival',
  'cannon',
  'impact',
  'tap',
  'loot',
  'skill',
  'blast',
]
export function soundSystem(cfg) {
  let ctx,
    master,
    music,
    fx,
    theme,
    scene = 'hangar',
    paused = false,
    last = -1,
    hidden = false
  const buffers = new Map(),
    loops = new Map(),
    actors = new Map(),
    cooldown = new Map()
  const volume = (param, v, time = 0.05) =>
    param.setTargetAtTime(v, ctx.currentTime, time)
  function load(name) {
    if (!buffers.has(name))
      buffers.set(
        name,
        fetch('/' + name + '.mp3')
          .then((r) => {
            if (!r.ok) throw Error(r.status)
            return r.arrayBuffer()
          })
          .then((data) => ctx.decodeAudioData(data))
          .catch(() => {
            buffers.delete(name)
          }),
      )
    return buffers.get(name)
  }
  function voice(buffer, bus, level, pan = 0, rate = 1, repeat = false) {
    const source = ctx.createBufferSource(),
      gain = ctx.createGain()
    const stereo = ctx.createStereoPanner?.()
    source.buffer = buffer
    source.loop = repeat
    source.playbackRate.value = rate
    gain.gain.value = level
    source.connect(gain)
    if (stereo) {
      stereo.pan.value = pan
      gain.connect(stereo).connect(bus)
    } else gain.connect(bus)
    source.start()
    return { source, gain: gain.gain, pan: stereo?.pan }
  }
  function configure() {
    if (!ctx) return
    volume(master.gain, cfg.mute || hidden ? 0 : cfg.volume / 100, 0.02)
    volume(music.gain, (cfg.music / 100) * (paused ? 0.24 : 0.68))
    volume(fx.gain, cfg.sfx / 100)
  }
  function resume() {
    if (!window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' })
      master = ctx.createGain()
      master.gain.value = 0
      music = ctx.createGain()
      fx = ctx.createGain()
      music.connect(master)
      fx.connect(master)
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.ratio.value = 5
      master.connect(limiter).connect(ctx.destination)
      configure()
      soundtrackFor(scene)
      for (const sample of samples) load(sample)
    }
    if (!hidden && ctx.state !== 'running') ctx.resume().catch(() => {})
  }
  async function soundtrackFor(name) {
    scene = name
    if (!ctx || theme?.name === name) return
    const data = await load(name)
    if (!data || theme?.name === name) return
    if (name !== scene) {
      buffers.delete(name)
      return
    }
    if (theme) {
      volume(theme.gain, 0, 0.13)
      theme.source.stop(ctx.currentTime + 0.8)
      buffers.delete(theme.name)
    }
    theme = { ...voice(data, music, 0, 0, 1, true), name }
    volume(theme.gain, 1, 0.18)
  }
  function play(name, level = 0.45, pan = 0, rate = 1, gate = 0) {
    if (!ctx || cfg.mute || hidden || !cfg.sfx) return
    const now = ctx.currentTime
    if (gate && now < (cooldown.get(name) || 0)) return
    cooldown.set(name, now + gate)
    load(name).then((buffer) => {
      if (buffer && !hidden && ctx.currentTime - now < 0.3)
        voice(buffer, fx, level, pan, rate)
    })
  }
  function engine(name, level, pan = 0) {
    const obj = loops.get(name)
    if (obj) {
      obj.target = level
      if (!obj.source) return
      if (obj.pan) volume(obj.pan, pan)
      volume(obj.gain, level, 0.08)
      return
    }
    if (!ctx || !level) return
    const state = { target: level }
    loops.set(name, state)
    load(name).then((buffer) => {
      if (!buffer) {
        loops.delete(name)
        return
      }
      if (loops.get(name) !== state) return
      Object.assign(state, voice(buffer, fx, 0, pan, 1, true))
      volume(state.gain, state.target, 0.1)
    })
  }
  function idle() {
    for (const loop of loops.values()) {
      if (loop.source) {
        volume(loop.gain, 0, 0.04)
        loop.source.stop(ctx.currentTime + 0.23)
      }
      loop.target = 0
    }
    loops.clear()
    actors.clear()
    last = -1
  }
  function setScene(map) {
    idle()
    paused = false
    configure()
    soundtrackFor(soundtrack[map] || 'hangar')
  }
  function suspend(value) {
    paused = value
    if (value) idle()
    configure()
  }
  function visibility(value) {
    hidden = value
    if (!ctx) return
    configure()
    if (value) {
      idle()
      ctx.suspend().catch(() => {})
    } else resume()
  }
  function update(s, id) {
    if (!ctx || hidden) return
    if (s.pause || s.end || s.pick) {
      if (!paused) suspend(true)
      return
    }
    if (paused) suspend(false)
    if (!cfg.sfx || cfg.mute || last === s.time) return
    if (s.time < last) idle()
    last = s.time
    const me = s.players.find((t) => t.id === id)
    if (!me) return
    let own = 0,
      rival = 0,
      pan = 0
    const amplitude = (x, y) =>
      Math.max(0, 1 - Math.hypot(x - me.x, y - me.y) / 11)
    const direction = (x) => Math.max(-0.85, Math.min(0.85, (x - me.x) / 6))
    for (const t of [...s.players, ...s.bots]) {
      const key = t.id
      const prev = actors.get(key)
      const distance = amplitude(t.x, t.y)
      const self = t === me
      if (prev && t.h && !s.delay) {
        const moved = Math.hypot(t.x - prev.x, t.y - prev.y)
        if (moved > 0.002 && moved < 1) {
          if (self) own = 0.26
          else if (distance * 0.19 > rival) {
            rival = distance * 0.19
            pan = direction(t.x)
          }
        }
        if (t.c > prev.c && !t.lock && t.flash && distance > 0.01)
          play(
            'cannon',
            self ? 0.83 : distance * 0.67,
            direction(t.x),
            (self ? 1 : t.bot ? 1.34 : 0.82) + Math.random() * 0.06,
          )
        if (!self && t.ping > prev.ping)
          play('loot', 0.29, direction(t.x), 1.38, 0.45)
        if (self) {
          if (t.cd > prev.cd) play('skill', 0.32)
          else if (t.h < prev.h) play('impact', 0.65, 0, 0.8)
          else if (
            t.practice > prev.practice ||
            t.shield > prev.shield ||
            t.rapid > prev.rapid ||
            t.card > prev.card ||
            t.h > prev.h ||
            t.haste > prev.haste ||
            t.boost > prev.boost
          )
            play('loot', 0.27, 0, t.practice ? 1.7 : 1, 0.24)
        }
      }
      actors.set(key, {
        x: t.x,
        y: t.y,
        c: t.c,
        h: t.h,
        practice: t.practice,
        ping: t.ping || 0,
        shield: t.shield,
        rapid: t.rapid,
        boost: t.boost || 0,
        card: t.card || 0,
        cd: t.cd || 0,
        haste: t.haste || 0,
      })
    }
    engine('engine', own)
    engine('rival', rival, pan)
    for (const hit of s.fx)
      if (hit.life === 10) {
        const gain = amplitude(hit.x, hit.y)
        if (gain > 0.02)
          play(
            hit.big ? 'blast' : 'impact',
            (hit.big ? 0.82 : 0.23) * gain,
            direction(hit.x),
            0.88 + Math.random() * 0.24,
            0.06,
          )
      }
  }
  return { resume, configure, play, setScene, suspend, update, visibility }
}
