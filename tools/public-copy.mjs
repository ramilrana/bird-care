// Makes the copy of the project that everybody may see, without its history and notes. Run: node tools/public-copy.mjs [folder] [--new]
// Files that were never public before stop it, until somebody has looked at them and --new is added.
// It only makes the folder and checks it. Nothing is sent anywhere.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { unpack } from '../src/world/packed.ts'
import { mayPublish } from './offline-files.mjs'

const GOES = [
  /^(src|tools|android)\/.+\.(ts|mts|js|mjs|css|json|ps1|java)$/,
  /^server\/[^/]+\.(ts|js|sql)$/,
  /^(index|look|birds|speed)\.html$/,
  /^(package|package-lock|tsconfig)\.json$/,
  /^(README\.md|CREDITS\.md|LICENSE|vite\.config\.ts|\.gitignore)$/,
]
const STAYS = [/^(docs|\.claude|mockups|assets-src)\//, /^(CLAUDE\.md|bird-references\.html|server\/README\.md)$/]
export function sortFiles(files, credited) {
  const out = { goes: [], stays: [], unknown: [] }
  for (const f of files) {
    const goes = f.startsWith('public/') ? mayPublish(f.slice(7), credited) : GOES.some((x) => x.test(f))
    out[STAYS.some((x) => x.test(f)) ? 'stays' : goes ? 'goes' : 'unknown'].push(f)
  }
  return out
}

const PRIVATE = {
  'an email address': /[\w.+-]{2,}@(?!example\.|users\.noreply\.github\.com)[a-z0-9-]+\.[a-z]{2,}/i,
  'a folder of this laptop': /\b[a-z]:[\\/]+(users|projects)[\\/]+\w/i,
  'an address of a home network': /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  'the address of an account server': /[\w-]+\.workers\.dev/i,
  'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY/,
  'a secret': /\b[0-9a-f]{64}\b/,
  'a token': /\b(gh[pousr]_|github_pat_|sk-|AKIA)[A-Za-z0-9_-]{16,}/,
  'the first dog': /Labra[d]or|Feral[M]otion/i,
}
/** In pictures, models and the app, letters stand together by chance, so only what cannot be chance is looked for. */
const ANYWHERE = ['a folder of this laptop', 'a private key', 'the first dog']
const MAIL = /[\w.+-]{4,}@(gmail|yahoo|ymail|hotmail|outlook|live|icloud|proton|protonmail)\.(com|me|ph)/i
/** What can be read in a file. Letters that take two bytes may begin at either one, and models are packed. */
function readable(name, bytes) {
  if (name.endsWith('.bcp')) {
    const plain = Buffer.from(unpack(new Uint8Array(bytes).buffer))
    bytes = Buffer.concat([bytes, plain])
  }
  return [bytes.toString('latin1'), bytes.toString('utf16le'), bytes.subarray(1).toString('utf16le')]
}
export function problems(name, bytes, names = []) {
  const wide = bytes[0] === 255 && bytes[1] === 254
  const noText = !wide && bytes.includes(0)
  const texts = wide ? [bytes.toString('utf16le')] : noText ? readable(name, bytes) : [bytes.toString('utf8')]
  const found = Object.entries(PRIVATE).filter(([what, x]) => (!noText || ANYWHERE.includes(what)) && texts.some((t) => x.test(t))).map(([what]) => what)
  if (noText && texts.some((t) => MAIL.test(t))) found.push('an email address')
  // Short names stand in pictures by chance.
  if (texts.some((t) => names.filter((n) => !noText || n.length > 5).some((n) => t.toLowerCase().includes(n.toLowerCase())))) found.push('a private name')
  return found.map((what) => `${name} has ${what} in it`)
}

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
const tracked = (dir) => git(dir, 'ls-files', '-z').split('\0').filter(Boolean)
/** Written in the public copy by this tool, so that no other folder is ever taken for it. */
const MARK = 'birdcare.publiccopy'
const isCopy = (dir) => {
  if (!existsSync(join(dir, '.git'))) return false
  try {
    return git(dir, 'config', '--local', MARK).trim() === 'yes'
  } catch {
    return false
  }
}
export const newFiles = (to, files) => {
  const there = isCopy(to) ? tracked(to) : []
  return files.filter((f) => !there.includes(f))
}
export function copyTo(from, to, files) {
  if (resolve(from) === resolve(to) || (existsSync(to) && readdirSync(to).length && !isCopy(to))) throw new Error(`${to} is not the public copy: something else is in it`)
  mkdirSync(to, { recursive: true })
  if (!isCopy(to)) {
    git(to, 'init', '-q', '-b', 'main')
    // Every upload carries a name and an address. Without this they would be those of the laptop.
    git(to, 'config', '--local', 'user.name', 'ramilrana')
    git(to, 'config', '--local', 'user.email', '56791556+ramilrana@users.noreply.github.com')
    git(to, 'config', '--local', MARK, 'yes')
  }
  const byHand = git(to, 'ls-files', '-o', '-z', '--exclude-standard').split('\0').filter((f) => f && !files.includes(f))
  if (byHand.length) throw new Error(`${to} holds something this tool did not put there: ${byHand.join(', ')}`)
  for (const f of tracked(to)) if (!files.includes(f)) rmSync(join(to, f), { force: true })
  for (const f of files) {
    mkdirSync(dirname(join(to, f)), { recursive: true })
    copyFileSync(join(from, f), join(to, f))
  }
}

if (process.argv[1]?.endsWith('public-copy.mjs')) {
  const stop = (why) => {
    console.error(`STOP: ${why}\nNothing was copied.`)
    process.exit(1)
  }
  const args = process.argv.slice(2)
  const to = resolve(args.find((a) => !a.startsWith('--')) ?? '../bird-care-public')
  if (git('.', 'status', '--porcelain')) stop('there are changes that are not saved in the project yet')
  const credited = JSON.parse(readFileSync('src/credits/credits.json', 'utf8')).flatMap((c) => c.files ?? [])
  const { goes, stays, unknown } = sortFiles(tracked('.'), credited)
  if (unknown.length) stop(`these files are on no list:\n${unknown.join('\n')}`)
  // The email address of the project never goes along, and is not written here either.
  const email = git('.', 'log', '--format=%ae%n%ce').split('\n').filter((x) => x.includes('@') && !/noreply/.test(x))
  const people = git('.', 'log', '--format=%an%n%cn').split('\n').flatMap((x) => x.trim().split(/\s+/).slice(1)).filter((x) => x.length > 3 && !/^(Opus|GitHub)$/.test(x))
  const names = [...new Set([...email.flatMap((x) => [x, x.split('@')[0]]), ...people])]
  const wrong = goes.flatMap((f) => problems(f, readFileSync(f), names))
  if (wrong.length) stop(wrong.join('\n'))
  const fresh = newFiles(to, goes)
  if (fresh.length && !args.includes('--new')) stop(`these files were never public before. Look at them, then add --new:\n${fresh.join('\n')}`)
  copyTo('.', to, goes)
  console.log(`${goes.length} files are in ${to}. ${stays.length} stay here.`)
}
