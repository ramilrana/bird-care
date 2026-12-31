// Keeps the whole game on the device, so that it opens without internet. The build fills in the files, each with a
// mark that changes with its contents, and writes this to sw.js: see tools/offline-files.mjs.
const FILES = '__FILES__'
const HOME = self.registration.scope
const store = () => caches.open('bird-care')
const keyOf = (path) => `${HOME}${path}?kept=${FILES[path]}`

/** Keeps an answer only when it is exactly the file of this version. A host may send the page instead of a file it
 * does not have, or already have a newer game. */
async function keep(kept, path, answer) {
  if (!answer.ok) throw new Error(`${path || 'the page'}: ${answer.status}`)
  const bytes = await answer.arrayBuffer()
  const mark = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
  if (!mark.startsWith(FILES[path])) throw new Error(`${path || 'the page'} is of another version`)
  await kept.put(keyOf(path), new Response(bytes, { headers: { 'content-type': answer.headers.get('content-type') ?? 'application/octet-stream' } }))
}
async function keepAll() {
  const kept = await store()
  // A few at a time, so that a slow connection is not flooded. Unless every file has come, this version is not used.
  const left = Object.keys(FILES)
  const fetchSome = async () => {
    for (let path = left.shift(); path !== undefined; path = left.shift()) {
      if (await kept.match(keyOf(path))) continue
      await keep(kept, path, await fetch(HOME + path, { cache: 'no-cache' }))
    }
  }
  await Promise.all([fetchSome(), fetchSome(), fetchSome()])
}
async function dropOld() {
  // An even newer game is getting ready, and shares the store. It tidies up when its turn comes.
  if (self.registration.installing || self.registration.waiting) return
  const kept = await store()
  const wanted = new Set(Object.keys(FILES).map(keyOf))
  for (const { url } of await kept.keys()) if (!wanted.has(url)) await kept.delete(url)
}
async function answer(path, request) {
  const kept = await store().catch(() => null)
  const found = await kept?.match(keyOf(path)).catch(() => null)
  if (found) return found
  const fresh = await fetch(request)
  if (kept) keep(kept, path, fresh.clone()).catch(() => {})
  return fresh
}

self.addEventListener('install', (e) => e.waitUntil(keepAll()))
self.addEventListener('activate', (e) => e.waitUntil(dropOld()))
// A newer game takes over only when the page asks, which it does before a game is opened.
self.addEventListener('message', (e) => {
  if (e.data === 'use now') self.skipWaiting()
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(HOME)) return
  const path = decodeURI(request.url.slice(HOME.length).split(/[?#]/)[0])
  if (Object.hasOwn(FILES, path)) e.respondWith(answer(path, request))
})
