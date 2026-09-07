/*
 * TenantFlow service worker — hand-written, no build step.
 *
 * Its one job is to make the installed app open like an app: the shell comes
 * off the disk on the first frame instead of waiting for a phone's network to
 * hand over a megabyte of JavaScript. A new version is fetched quietly in the
 * background and announced to the page, which is the only honest way to do it
 * — swapping the code under a user mid-session breaks whatever they were doing.
 *
 * Deliberately not cached: anything under /api. Rent, bills and complaints are
 * live data, and a stale figure shown with confidence is worse than a spinner.
 */

const SHELL = 'tenantflow-shell'
const ASSETS = 'tenantflow-assets'

/** Hashed build output is immutable, so the cache only needs a size ceiling. */
const ASSET_LIMIT = 60

/** Enough to boot offline: the document plus the installed-app furniture. */
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) =>
      // One bad URL must not fail the whole install, hence per-item adds.
      Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))))
    )
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names.filter((n) => n !== SHELL && n !== ASSETS).map((n) => caches.delete(n))
      )
      await self.clients.claim()
    })()
  )
})

/** The page asks for the new version when the user says so, never before. */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  // keys() is insertion-ordered, so the front is the least recently added.
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) {
    await cache.delete(key)
  }
}

/**
 * Serve from cache at once, refresh in the background.
 *
 * This is what turns a cold open into an instant one. The revalidation is
 * deliberately not awaited: the user already has a usable screen, and the
 * newer copy is for the next open.
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)

  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone())
      return response
    })
    .catch(() => null)

  if (cached) {
    if (cacheName === ASSETS) network.then(() => trim(ASSETS, ASSET_LIMIT))
    return cached
  }
  const fresh = await network
  if (fresh) return fresh
  throw new Error('offline and not cached')
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS)
  const cached = await cache.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response && response.ok) {
    await cache.put(request, response.clone())
    await trim(ASSETS, ASSET_LIMIT)
  }
  return response
}

/** The document behind every in-app URL, cached copy first. */
async function shell(request) {
  try {
    return await staleWhileRevalidate(new Request('/'), SHELL)
  } catch {
    const cached = await caches.match('/')
    return cached ?? fetch(request)
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Live data is never served from a cache.
  if (url.pathname.startsWith('/api/')) return

  // Every in-app URL is served by the same document, so all navigations —
  // /launch, /app/rent, a deep link from a notification — resolve to the
  // cached shell and paint immediately, online or off.
  if (request.mode === 'navigate') {
    event.respondWith(shell(request))
    return
  }

  // Hashed filenames can never go stale, so this is the cheap path.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request))
    return
  }

  if (url.pathname.startsWith('/icons/') || PRECACHE.includes(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, SHELL))
  }
})
