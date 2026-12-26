const VERSION = 'tank-front-06-0'
const files = [
  '/',
  '/game.js',
  '/audio.mjs',
  ...[
    'hangar',
    'pine',
    'mesa',
    'ice',
    'night',
    'swamp',
    'lava',
    'engine',
    'rival',
    'cannon',
    'impact',
    'tap',
    'loot',
    'skill',
    'blast',
  ].map((name) => '/' + name + '.mp3'),
  '/core.mjs',
  '/world.mjs',
  '/royale.mjs',
  '/render.mjs',
  '/icons.mjs',
  '/style.css',
  '/logo.svg',
  '/pilot.svg',
  '/frontier.webp',
  '/pine.webp',
  '/mesa.webp',
  '/ice.webp',
  '/objects.webp',
  '/vehicles.webp',
  '/font.css',
  '/qrcode.mjs',
]
for (const lang of ['latin', 'latin-ext', 'extra', 'vietnamese']) {
  files.push('/barlow-condensed-' + lang + '-800-normal.woff2')
  for (const w of [600, 900])
    files.push('/be-vietnam-pro-' + lang + '-' + w + '-normal.woff2')
}
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(VERSION)
      await c.addAll(files.map((f) => new Request(f, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('tank-front-') && key !== VERSION)
          await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (
    e.request.method !== 'GET' ||
    u.origin !== location.origin ||
    !files.includes(u.pathname)
  )
    return
  e.respondWith(
    (async () => {
      const cache = await caches.open(VERSION)
      return (await cache.match(u.pathname)) || fetch(e.request)
    })(),
  )
})
