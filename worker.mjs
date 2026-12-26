import { Session, validRoom } from './session.mjs'
export default {
  fetch(req, env) {
    const path = new URL(req.url).pathname
    if (!validRoom(path)) return new Response('Unknown room', { status: 404 })
    return env.ROOM.get(env.ROOM.idFromName(path)).fetch(req)
  },
}
export class Room {
  session = new Session()
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('WebSocket required', { status: 426 })
    const [client, ws] = Object.values(new WebSocketPair())
    ws.accept()
    this.session.open(ws, new URL(req.url))
    return new Response(null, { status: 101, webSocket: client })
  }
}
