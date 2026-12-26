const { Session, validRoom } = require('./session.mjs'),
  rooms = new Map(),
  fs = require('fs')
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain',
}
const server = require('http').createServer((req, res) => {
  const file = req.url.split('?')[0].slice(1) || 'index.html'
  const type = types[file.split('.').pop()]
  if (
    !/^[\w.-]+$/.test(file) ||
    !type ||
    !fs.existsSync(__dirname + '/public/' + file)
  )
    return res.writeHead(404).end()
  res.setHeader('Content-Type', type)
  if (['html', 'js', 'mjs', 'css'].includes(file.split('.').pop()))
    res.setHeader('Cache-Control', 'no-store')
  fs.createReadStream(__dirname + '/public/' + file).pipe(res)
})
new (require('ws').WebSocketServer)({ server, maxPayload: 512 }).on(
  'connection',
  (ws, req) => {
    const url = new URL(req.url, 'http://localhost'),
      key = url.pathname
    if (!validRoom(key)) return ws.close(4002)
    const r = rooms.get(key) || new Session(() => rooms.delete(key))
    r.open(ws, url)
    if (r.clients.size) rooms.set(key, r)
  },
)
server.listen(process.env.PORT || 4174)
