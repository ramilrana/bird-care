// Tries the finished build in the laptop's own Chrome: opening without internet, and changing to a newer game.
// It uses an empty profile of its own. Run after npm run build: node tools/try-offline.mjs
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { writeWorker } from './offline-files.mjs'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 5191
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' }
const temp = mkdtempSync(join(tmpdir(), 'bird-offline-'))
const site = join(temp, 'site')
cpSync('dist', site, { recursive: true })

let server
let asked = []
const open = () =>
  new Promise((done) => {
    server = createServer((req, res) => {
      const path = decodeURI(new URL(req.url, 'http://x').pathname)
      asked.push(path)
      // Cloudflare Pages does this too.
      if (path === '/index.html') return res.writeHead(308, { location: '/' }).end()
      try {
        const file = join(site, path === '/' ? 'index.html' : path)
        statSync(file)
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(readFileSync(file))
      } catch {
        res.writeHead(404).end()
      }
    }).listen(PORT, done)
  })
const shut = () => new Promise((done) => (server.close(done), server.closeAllConnections()))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(temp, 'profile')}`, '--no-first-run', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=780,400', 'about:blank'])
const address = await new Promise((done, no) => {
  let text = ''
  chrome.stderr.on('data', (d) => {
    text += d
    const m = text.match(/ws:\/\/127\.0\.0\.1:(\d+)/)
    if (m) done(m[1])
  })
  setTimeout(() => no(new Error('Chrome did not start')), 15_000)
})
const [tab] = (await (await fetch(`http://127.0.0.1:${address}/json`)).json()).filter((t) => t.type === 'page')
const ws = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const waiting = new Map()
ws.onmessage = (m) => {
  const x = JSON.parse(m.data)
  waiting.get(x.id)?.(x.result)
}
const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))))
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value
const until = async (what, expression, seconds = 25) => {
  for (let i = 0; i < seconds * 4; i++) {
    const v = await run(expression).catch(() => null)
    if (v) return v
    await sleep(250)
  }
  throw new Error(`Never happened: ${what}. The page says: ${await run('document.body.innerText.slice(0, 200)')}`)
}
const visit = async () => {
  await send('Page.navigate', { url: 'about:blank' })
  await sleep(300)
  await send('Page.navigate', { url: `http://localhost:${PORT}/` })
}
const OPEN = "[...document.querySelectorAll('.choose, .start')].some((e) => !e.hidden)"
let failed = false
try {
  await open()
  await visit()
  await until('the game opens', OPEN)
  const kept = await until('everything is kept', "navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated' && caches.open('bird-care').then((c) => c.keys()).then((k) => k.length))")
  console.log(`1. First visit: the game opens, ${kept} files kept`)

  await shut()
  asked = []
  await visit()
  await until('the game opens without internet', OPEN)
  await run("(() => { const i = document.querySelector('.choose input'); i.value = 'Ana'; [...document.querySelectorAll('.choose button')].find((b) => /^Start/.test(b.textContent)).click() })()")
  await sleep(1000)
  if (!(await until('a game starts', "/Ana/.test(document.querySelector('.status').textContent) && 'yes'"))) throw new Error()
  await visit()
  await until('the saved game is offered', "/Welcome back, Ana/.test(document.body.innerText)")
  console.log('2. Without internet: the game opens, a new game starts, and the saved game is there on the next visit')

  const page = join(site, 'index.html')
  writeFileSync(page, readFileSync(page, 'utf8').replace('<title>Bird Care</title>', '<title>Bird Care, newer</title>'))
  writeWorker(site)
  await open()
  asked = []
  await visit()
  await until('the game opens', OPEN)
  const title = await run('document.title')
  await until('the newer game is fetched', 'navigator.serviceWorker.getRegistration().then((r) => !!r?.waiting)')
  if ((await run('document.title')) !== title || title !== 'Bird Care') throw new Error('The game changed in the middle of play')
  const again = asked.filter((p) => p !== '/sw.js')
  console.log(`3. A newer game: fetched quietly (${again.join(' ')}), while the old one plays on`)
  await visit()
  await until('the newer game is used', "document.title === 'Bird Care, newer' && " + OPEN)
  await until('the saved game is still there', "/Welcome back, Ana/.test(document.body.innerText)")
  console.log('4. Next start: the newer game, with the same saved game')
} catch (e) {
  failed = true
  console.error('FAILED', e.message)
}
ws.close()
chrome.kill()
if (server.listening) await shut()
await sleep(1000)
try {
  rmSync(temp, { recursive: true, force: true })
} catch {
  // Chrome may hold on to its profile a little longer.
}
process.exit(failed ? 1 : 0)
