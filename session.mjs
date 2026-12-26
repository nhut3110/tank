import { join, frame, TTL } from './public/core.mjs'
export const validRoom = (path) => /^\/room\/[A-Z2-9]{6}$/.test(path)
export const GRACE = 60_000

// A pilot owns a seat. A replacement socket can take over the same seat,
// including while the previous transport is still waiting for a TCP timeout.
class Peer {
  constructor(ws, recoverable) {
    this.socket = ws
    if (recoverable) this.ticket = crypto.randomUUID()
  }
  get bufferedAmount() {
    return this.socket ? this.socket.bufferedAmount || 0 : Infinity
  }
  send(data) {
    if (this.socket?.readyState === 1) this.socket.send(data)
  }
  close(...args) {
    this.socket?.close(...args)
  }
}

export class Session {
  clients = new Map()
  constructor(empty = () => {}) {
    this.empty = empty
  }
  open(ws, url) {
    if (this.expires && this.expires <= Date.now()) this.clear()
    if (url.searchParams.has('resume')) {
      if (!this.s) return ws.close(4002, 'Unavailable')
      // Keep the private ticket out of invite URLs and HTTP request logs.
      const timeout = setTimeout(() => ws.close(4007, 'Expired'), 5000)
      const auth = (e) => {
        clearTimeout(timeout)
        ws.removeEventListener('message', auth)
        const ticket = e.data
        const peer =
          typeof ticket === 'string' &&
          ticket.length === 36 &&
          [...this.clients.values()].find((p) => p.ticket === ticket)
        const now = Date.now()
        if (
          !peer ||
          (peer.until && now >= peer.until) ||
          (this.expires && now >= this.expires)
        )
          return ws.close(4007, 'Expired')
        const old = peer.socket
        clearTimeout(peer.release)
        peer.until = 0
        peer.socket = ws
        peer.input = {}
        peer.revision = null
        old?.close(4008, 'Replaced')
        peer.send(JSON.stringify({ id: peer.id, ticket: peer.ticket }))
        this.attach(peer, ws)
      }
      ws.addEventListener('message', auth)
      ws.addEventListener('close', () => clearTimeout(timeout))
      return
    }
    const create = url.searchParams.has('create')
    if (create === !!this.s)
      return ws.close(create ? 4004 : 4002, 'Unavailable')
    const peer = new Peer(ws, url.searchParams.has('recover'))
    join(this, peer)
    if (peer.receive) this.attach(peer, ws)
  }
  remove(peer) {
    clearTimeout(peer.release)
    peer.socket = null
    peer.leave()
    if (!this.clients.size) this.clear()
    else this.pump()
  }
  attach(peer, ws) {
    let windowStart = 0,
      messages = 0
    ws.addEventListener('message', (e) => {
      if (
        peer.socket !== ws ||
        typeof e.data !== 'string' ||
        e.data.length > 512
      )
        return
      if (e.data === 'leave') {
        this.remove(peer)
        ws.close(4000, 'Left')
        return
      }
      if (Date.now() - windowStart >= 1000) {
        messages = 0
        windowStart = Date.now()
      }
      if (++messages > 70) return
      peer.receive(e.data)
      if (!this.timer || this.s.pause) this.pump()
    })
    const stop = (event) => {
      if (peer.socket !== ws) return
      if (!peer.ticket || event.code === 4000) return this.remove(peer)
      peer.socket = null
      peer.input = {}
      peer.until = Date.now() + GRACE
      peer.release = setTimeout(() => this.remove(peer), GRACE)
      this.pump()
    }
    ws.addEventListener('close', stop)
    ws.addEventListener('error', stop)
    if (!this.timer) this.pump()
  }
  pump() {
    clearTimeout(this.timer)
    clearTimeout(this.cleanup)
    this.timer = null
    if (![...this.clients.values()].some((p) => p.socket)) {
      // The seats' own timeout will reclaim this room, even if it was running.
      if (this.expires)
        this.cleanup = setTimeout(
          () => this.clear(),
          Math.max(0, this.expires - Date.now()),
        )
      return
    }
    frame(this)
    if (this.s.run && !this.s.pause) {
      this.expires = 0
      this.timer = setTimeout(() => this.pump(), 1000 / 30)
    } else {
      // Post-game requests cannot extend the deadline.
      if (!this.expires) this.expires = Date.now() + TTL
      this.cleanup = setTimeout(
        () => this.clear(),
        Math.max(0, this.expires - Date.now()),
      )
      // A stopped lobby wakes on the next input or join. Keep the room deadline.
      if (
        this.s.warmup &&
        (this.s.shots.length ||
          this.s.fx.length ||
          this.s.targets.some((t) => t.hit) ||
          this.s.players.some((p) => {
            const input = this.clients.get(p.id)?.input
            return p.c || p.flash || p.cd || input?.x || input?.y || input?.fire
          }))
      )
        this.timer = setTimeout(() => this.pump(), 1000 / 30)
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
      clearTimeout(p.release)
      const socket = p.socket
      p.socket = null
      try {
        socket?.close(4005, 'Expired')
      } catch {}
    }
    this.clients.clear()
    this.empty()
  }
}
