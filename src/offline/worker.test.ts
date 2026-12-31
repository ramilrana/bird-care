import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { beforeEach, expect, test } from 'vitest'

const HOME = 'https://birds.example/'
/** Stands in for the browser's store of files. */
class Store {
  kept = new Map<string, Response>()
  async match(k: string) {
    return this.kept.get(k)?.clone()
  }
  async put(k: string, r: Response) {
    this.kept.set(k, r)
  }
  async delete(k: string) {
    return this.kept.delete(k)
  }
  async keys() {
    return [...this.kept.keys()].map((url) => ({ url }))
  }
}
let store: Store
let web: Record<string, string>
let asked: string[]
let online: boolean
/** Like a host that shows the page for every address it does not know. */
let kind: boolean
let broken: boolean
const mark = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12)
const marks = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, mark(v)]))
beforeEach(() => {
  store = new Store()
  web = { '': 'page 1', 'a.js': 'code 1', 'fox.bcp': 'fox' }
  asked = []
  online = true
  kind = broken = false
})
/** Runs the worker as the browser does, and gives its answers back. */
const worker = (files: Record<string, string>) => {
  const on: Record<string, (e: any) => void> = {}
  let skipped = false
  const self = { addEventListener: (t: string, f: (e: any) => void) => (on[t] = f), registration: { scope: HOME, installing: null as unknown, waiting: null as unknown }, skipWaiting: () => void (skipped = true), location: { origin: 'https://birds.example' } }
  const fetch = async (what: string | { url: string }) => {
    const url = typeof what === 'string' ? what : what.url
    asked.push(url.replace(HOME, ''))
    if (!online) throw new TypeError('no internet')
    const body = web[url.replace(HOME, '')] ?? (kind ? web[''] : undefined)
    return new Response(body ?? 'none', { status: body === undefined ? 404 : 200 })
  }
  const code = readFileSync('src/offline/worker.js', 'utf8').replace("'__FILES__'", JSON.stringify(files))
  new Function('self', 'caches', 'fetch', code)(self, { open: async () => (broken ? Promise.reject(new Error('disk')) : store) }, fetch)
  const wait = async (type: string, more = {}) => {
    let done: Promise<unknown> = Promise.resolve()
    on[type]({ ...more, waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
  }
  return {
    registration: self.registration,
    install: () => wait('install'),
    activate: () => wait('activate'),
    tell: (data: unknown) => on.message({ data }),
    skipped: () => skipped,
    get: async (path: string, more = {}) => {
      let answer: Promise<Response> | undefined
      on.fetch({ request: { url: new URL(path, HOME).href, method: 'GET', mode: 'cors', ...more }, waitUntil: () => {}, respondWith: (r: Promise<Response>) => (answer = r) })
      return answer && (await answer).text()
    },
  }
}
const ONE = marks({ '': 'page 1', 'a.js': 'code 1', 'fox.bcp': 'fox' })

test('after the first visit the whole game opens without internet', async () => {
  const w = worker(ONE)
  await w.install()
  await w.activate()
  online = false
  expect(await w.get('', { mode: 'navigate' })).toBe('page 1')
  expect(await w.get('?from=home', { mode: 'navigate' })).toBe('page 1')
  expect(await w.get('fox.bcp')).toBe('fox')
})
test('a half-finished download is never used', async () => {
  delete web['fox.bcp']
  await expect(worker(ONE).install()).rejects.toThrow()
})
test('an update fetches only what changed, and the old game keeps its own files until then', async () => {
  const old = worker(ONE)
  await old.install()
  await old.activate()
  web['a.js'] = 'code 2'
  asked = []
  const next = worker({ ...ONE, 'a.js': mark('code 2') })
  await next.install()
  expect(asked).toEqual(['a.js'])
  expect(await old.get('a.js')).toBe('code 1')
  await next.activate()
  expect(await next.get('a.js')).toBe('code 2')
  expect(store.kept.size).toBe(3)
})
test('it waits for the start of a game before it takes over', async () => {
  const w = worker(ONE)
  await w.install()
  expect(w.skipped()).toBe(false)
  w.tell('use now')
  expect(w.skipped()).toBe(true)
})
test('a file of another version, or the page in place of a missing file, is never kept', async () => {
  web['a.js'] = 'code of a newer game'
  await expect(worker(ONE).install()).rejects.toThrow('a.js')
  delete web['a.js']
  kind = true
  await expect(worker(ONE).install()).rejects.toThrow('a.js')
  expect([...store.kept.keys()].some((k) => k.includes('a.js'))).toBe(false)
})
test('when the device cannot read its store, the game still comes from the internet', async () => {
  const w = worker(ONE)
  await w.install()
  broken = true
  expect(await w.get('a.js')).toBe('code 1')
})
test('taking over leaves the files of an even newer game alone', async () => {
  const w = worker(ONE)
  await w.install()
  await store.put(`${HOME}a.js?kept=newer`, new Response('code 3'))
  w.registration.installing = {}
  await w.activate()
  expect(store.kept.size).toBe(4)
  w.registration.installing = null
  await w.activate()
  expect(store.kept.size).toBe(3)
})
test('the kind of each file is kept, as browsers refuse code without it', async () => {
  const w = worker(ONE)
  await w.install()
  expect([...store.kept.values()].every((x) => x.headers.get('content-type')?.startsWith('text/plain'))).toBe(true)
})
test('a kept file that was lost is fetched and kept again', async () => {
  const w = worker(ONE)
  await w.install()
  store.kept.clear()
  expect(await w.get('a.js')).toBe('code 1')
  await new Promise((r) => setTimeout(r, 20))
  online = false
  expect(await w.get('a.js')).toBe('code 1')
})
test('other sites, and anything that is not reading, are left alone', async () => {
  const w = worker(ONE)
  await w.install()
  expect(await w.get('https://elsewhere.example/a.js')).toBeUndefined()
  expect(await w.get('a.js', { method: 'POST' })).toBeUndefined()
  expect(await w.get('unknown.txt')).toBeUndefined()
})
