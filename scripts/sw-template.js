// File này được vite.config.ts xử lý thành dist/sw.js khi build.
const FILES = __FILES__
const CACHE = 'solar-english-coach'
const keyFor = (path) => new URL(`${path}?rev=${FILES[path]}`, self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const missing = []
    for (const path of Object.keys(FILES)) {
      if (!(await cache.match(keyFor(path)))) missing.push(path)
    }
    // Chỉ tải file mới hoặc đã đổi, mỗi lượt 6 file.
    while (missing.length) {
      await Promise.all(missing.splice(0, 6).map(async (path) => {
        const response = await fetch(new URL(path, self.registration.scope), { cache: 'reload' })
        if (!response.ok) throw new Error(`Không tải được ${path}`)
        await cache.put(keyFor(path), response)
      }))
    }
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const keep = new Set(Object.keys(FILES).map(keyFor))
    for (const request of await cache.keys()) {
      if (!keep.has(request.url)) await cache.delete(request)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  let path = decodeURIComponent(url.pathname.slice(scope.pathname.length))
  if (event.request.mode === 'navigate' && !FILES[path]) path = 'index.html'
  if (!FILES[path]) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    return (await cache.match(keyFor(path))) || fetch(event.request)
  })())
})
