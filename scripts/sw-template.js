// File này được vite.config.ts xử lý thành dist/sw.js khi build.
const FILES = __FILES__
const CACHE = 'solar-english-coach'
const keyFor = (path) => new URL(`${path}?rev=${FILES[path]}`, self.registration.scope).href

// Mạng hoặc máy chủ lỗi tạm thời thì thử lại, tối đa 5 lần cho mỗi file.
async function download(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(new URL(path, self.registration.scope), {
        cache: 'reload',
        signal: AbortSignal.timeout(20000),
      })
      if (!response.ok) throw new Error(`Không tải được ${path}: ${response.status}`)
      // Đọc hết nội dung trước khi lưu, để mất mạng giữa chừng cũng được thử lại.
      const body = await response.blob()
      return new Response(body, { headers: { 'Content-Type': response.headers.get('Content-Type') || body.type } })
    } catch (error) {
      if (attempt === 5) throw error
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)))
    }
  }
}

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
        await cache.put(keyFor(path), await download(path))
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
