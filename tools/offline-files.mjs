// Finishes the build: writes sw.js, which keeps the game on the device, and checks what would be published.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkLinks } from './android-files.mjs'

const all = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(join(dir).length + 1).replaceAll('\\', '/'))
    .sort()

/** The Android app, and what the host needs for it. */
const APP = ['_redirects', '_headers', 'app/assetlinks.json', 'bird-care.apk']
const PROOF = '/.well-known/assetlinks.json /app/assetlinks.json 200'
/** Only for hosts, for sharing a link and for installing. */
const UNUSED = ['sw.js', '404.html', 'icons/share.jpg', 'icons/icon-512.png', ...APP]
export const listFiles = (dir) =>
  Object.fromEntries(
    all(dir)
      .filter((f) => !UNUSED.includes(f))
      .map((f) => [f === 'index.html' ? '' : f, createHash('sha256').update(readFileSync(join(dir, f))).digest('hex').slice(0, 12)]),
  )
export function writeWorker(dir) {
  const code = readFileSync('src/offline/worker.js', 'utf8')
  writeFileSync(join(dir, 'sw.js'), code.replace("'__FILES__'", JSON.stringify(listFiles(dir), null, 1)))
}

const REAL = 'https://bird-care-garden.pages.dev'
/** Accounts are switched on only when all is ready for them. */
export function accountsProblem({ SITE_URL = '', ACCOUNTS_URL, ACCOUNTS_READY }, maker = '') {
  if (!ACCOUNTS_URL) return ''
  if (!/^https:\/\/|^http:\/\/localhost:/.test(ACCOUNTS_URL)) return 'ACCOUNTS_URL has to begin with https'
  if (ACCOUNTS_URL.endsWith('/')) return 'ACCOUNTS_URL has to be without the last slash'
  if (SITE_URL.replace(/\/$/, '') !== REAL) return ''
  if (ACCOUNTS_READY !== 'yes') return 'Accounts are not for real players yet'
  return maker ? '' : 'Parents have to be told who makes the game and how to reach them: MAKER in src/account/stored.ts'
}
/** Only the game for real players goes to dist, which the owner uploads. One for trying accounts can so not be taken for it. */
export const outDir = ({ SITE_URL = '', ACCOUNTS_URL }) => (ACCOUNTS_URL && SITE_URL.replace(/\/$/, '') !== REAL ? 'dist-trial' : 'dist')
/** Everything that may be published. Models and sounds also have to be in the credits, so that no original slips through. */
const ALLOWED = [/^(index|404)\.html$/, /^sw\.js$/, /^manifest\.webmanifest$/, /^assets\/[^/]+\.(js|css)$/, /^(birds|book)\/[^/]+\.webp$/, /^icons\/[^/]+\.(png|svg|jpg)$/, /^licenses\/[^/]+\.txt$/]
/** `f` is a path inside the published folder. */
export const mayPublish = (f, credited) => ALLOWED.some((x) => x.test(f)) || credited.includes(f) || APP.includes(f)
export function checkFiles(dir, accounts = false) {
  const files = all(dir)
  const credited = JSON.parse(readFileSync('src/credits/credits.json', 'utf8')).flatMap((c) => c.files ?? [])
  const wrong = files.filter((f) => !mayPublish(f, credited)).map((f) => `${f} must not be published`)
  for (const f of files.filter((x) => /^assets\/.*\.js$/.test(x))) if (/["'`]practice["'`]|speed-report/.test(readFileSync(join(dir, f), 'utf8'))) wrong.push(`${f} has the practice game or the speed test in it`)
  if (!accounts) for (const f of files.filter((x) => /^assets\/.*\.js$/.test(x))) if (/bird-care\.account|rescue code/i.test(readFileSync(join(dir, f), 'utf8'))) wrong.push(`${f} has accounts in it, and should not`)
  const text = (f) => readFileSync(join(dir, f), 'utf8')
  if (files.includes('app/assetlinks.json')) wrong.push(...checkLinks(text('app/assetlinks.json')))
  else if (files.includes('bird-care.apk')) wrong.push('bird-care.apk is there without app/assetlinks.json')
  if (files.includes('bird-care.apk') && !(files.includes('_redirects') && text('_redirects').split(/\r?\n/).includes(PROOF))) wrong.push('_redirects does not lead to app/assetlinks.json')
  return wrong
}
