import { join, frame, TTL } from './public/core.mjs'
export const validRoom = (path) => /^\/room\/[A-Z2-9]{6}$/.test(path)
export class Session {
  clients = new Map()
  constructor(empty = () => {}) {
    this.empty = empty
  }
  open(ws, url) {
    if (this.expires && this.expires <= Date.now()) this.clear()
    const create = url.searchParams.has('create')
    if (create === !!this.s)
      return ws.close(create ? 4004 : 4002, 'Unavailable')
    const peer = {
      get bufferedAmount() {
        return ws.bufferedAmount || 0
      },
      send: (data) => {
        if (ws.readyState === 1) ws.send(data)
      },
      close: (...args) => ws.close(...args),
    }
    join(this, peer)
    if (!peer.receive) return
    let windowStart = 0,
      messages = 0
    ws.addEventListener('message', (e) => {
      if (!this.s) return
      if (!peer.live || typeof e.data !== 'string' || e.data.length > 512)
        return
      if (Date.now() - windowStart >= 1000) {
        messages = 0
        windowStart = Date.now()
      }
      if (++messages > 70) return
      peer.receive(e.data)
      if (!this.timer || this.s.pause) this.pump()
    })
    peer.live = true
    const stop = () => {
      if (!peer.live) return
      peer.live = false
      peer.leave()
      if (!this.clients.size) this.clear()
      else if (!this.timer) this.pump()
    }
    ws.addEventListener('close', stop)
    ws.addEventListener('error', stop)
    if (!this.timer) this.pump()
  }
  pump() {
    clearTimeout(this.timer)
    clearTimeout(this.cleanup)
    this.timer = null
    frame(this)
    if (this.s.run && !this.s.pause) {
      this.expires = 0
      this.timer = setTimeout(() => this.pump(), 1000 / 30)
    } else {
      // Post-game requests cannot extend the deadline. Never tick an idle room.
      if (!this.expires) this.expires = Date.now() + TTL
      this.cleanup = setTimeout(
        () => this.clear(),
        Math.max(0, this.expires - Date.now()),
      )
    }
  }
  clear() {
    clearTimeout(this.timer)
    clearTimeout(this.cleanup)
    this.timer =
      this.cleanup =
      this.s =
      this.grid =
      this.last =
      this.brains =
        null
    this.expires = 0
    for (const p of this.clients.values()) {
      p.live = false
      try {
        p.close(4005, 'Expired')
      } catch {}
    }
    this.clients.clear()
    this.empty()
  }
}
