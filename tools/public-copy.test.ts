import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { pack } from '../src/world/packed.ts'
import { copyTo, newFiles, problems, sortFiles } from './public-copy.mjs'

const credited = ['models/dog.bcp', 'sounds/dog.mp3']
test('the game goes along, and notes stay here', () => {
  const goes = ['src/main.ts', 'src/ui/style.css', 'src/book/facts.json', 'server/accounts.js', 'android/make-app.ps1', 'tools/public-copy.mjs', 'public/models/dog.bcp', 'public/sounds/dog.mp3', 'public/book/macaw.webp', 'public/bird-care.apk', 'README.md', 'LICENSE', 'index.html', '.gitignore']
  const stays = ['docs/STATUS.md', 'docs/superpowers/plans/x.md', 'CLAUDE.md', '.claude/launch.json', 'mockups/serve.js', 'bird-references.html', 'server/README.md', 'assets-src/cage.glb']
  expect(sortFiles([...goes, ...stays], credited)).toEqual({ goes, stays, unknown: [] })
})
test('a file nobody thought about stops the copy', () => {
  const unknown = ['notes.txt', '.env', 'secret/key.txt', 'server/.dev.vars', 'src/old.glb', 'tools/photo.jpg', 'public/models/labra.glb', 'public/sounds/new.mp3', 'public/notes.txt', 'android/bird-care.keystore', 'client_secret.json', 'docs.md']
  expect(sortFiles(unknown, credited)).toEqual({ goes: [], stays: [], unknown })
})
// Put together here, so that this file itself may go along.
const at = '@'
const bad: Record<string, string> = {
  'an email address': `write to somebody${at}gmail.com now`,
  'a folder of this laptop': ['C:', 'Users', 'Somebody', 'key'].join('\\'),
  'an address of a home network': ['192', '168', '1', '20'].join('.') + ':5189',
  'the address of an account server': ['https://trial', 'somebody', 'workers', 'dev'].join('.'),
  'a private key': `-----BEGIN RSA PRIVATE ${'KEY'}-----`,
  'a secret': `"${'0f3a9c17'.repeat(8)}"`,
  'a token': `ghp_${'aB3dE6gH9k'.repeat(4)}`,
  'the first dog': `Realistic Labra${'dor'}`,
}
test.each(Object.entries(bad))('%s stops the copy', (what, text) => {
  expect(problems('src/x.ts', Buffer.from(`fine\n${text}\n`))).toEqual([`src/x.ts has ${what} in it`])
})
test('folders are found with other slashes, and in files that are no text', () => {
  for (const text of [['C:', 'Users', 'Somebody'].join('/'), ['C:', 'Projects', 'x'].join('\\\\'), ['c:', 'users', 'somebody'].join('\\')]) expect(problems('a.ts', Buffer.from(text)), text).toHaveLength(1)
  const hidden = Buffer.concat([Buffer.from([0, 1, 2, 255]), Buffer.from(['C:', 'Users', 'Somebody'].join('\\'), 'utf16le')])
  expect(problems('public/models/boy.glb', hidden)).toEqual(['public/models/boy.glb has a folder of this laptop in it'])
})
test('names that are given are looked for everywhere, whatever the capitals', () => {
  expect(problems('a.webp', Buffer.concat([Buffer.from([0]), Buffer.from('By Some.Body')]), ['some.body'])).toEqual(['a.webp has a private name in it'])
})
test('it looks into packed models, text of two bytes a sign, and the notes inside pictures', () => {
  const path = ['C:', 'Users', 'Somebody'].join('\\')
  expect(problems('public/models/dog.bcp', Buffer.from(pack(new TextEncoder().encode(path.padEnd(64)))))).toEqual(['public/models/dog.bcp has a folder of this laptop in it'])
  const email = `somebody${at}gmail.com`
  expect(problems('a.ts', Buffer.from('\ufeff' + email, 'utf16le'))).toEqual(['a.ts has an email address in it'])
  expect(problems('a.jpg', Buffer.concat([Buffer.from([255, 216, 0]), Buffer.from(email)]))).toEqual(['a.jpg has an email address in it'])
})
test('ordinary text is fine', () => {
  for (const text of ['npm @types/node 26.6.12', `ana${at}example.com`, `1+me${at}users.noreply.github.com`, 'https://bird-care-garden.pages.dev', 'it ends in workers.dev', '$HOME\\bird-care-app-key', 'version 10.2.3']) expect(problems('a.ts', Buffer.from(text)), text).toEqual([])
})

const place = () => mkdtempSync(join(tmpdir(), 'public-copy-'))
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
test('the copy holds just the files, also when one is gone since the last time, and leaves other things', () => {
  const [from, to] = [place(), place()]
  try {
    mkdirSync(join(from, 'src'))
    writeFileSync(join(from, 'src/a.ts'), 'a')
    writeFileSync(join(from, 'README.md'), 'r')
    writeFileSync(join(from, '.gitignore'), 'node_modules/\n')
    copyTo(from, to, ['README.md', '.gitignore'])
    // An upload carries a name and an address, and must not take those of the laptop.
    expect(git(to, 'config', '--local', 'user.email').trim()).toMatch(/@users\.noreply\.github\.com$/)
    expect(git(to, 'config', '--local', 'user.name').trim()).toBe('ramilrana')
    mkdirSync(join(to, 'src'))
    writeFileSync(join(to, 'src/old.ts'), 'old')
    git(to, 'add', '.')
    mkdirSync(join(to, 'node_modules'))
    writeFileSync(join(to, 'node_modules/x.js'), 'x')
    copyTo(from, to, ['src/a.ts', 'README.md', '.gitignore'])
    expect(readFileSync(join(to, 'src/a.ts'), 'utf8')).toBe('a')
    expect(['README.md', 'src/old.ts', 'node_modules/x.js'].map((f) => existsSync(join(to, f)))).toEqual([true, false, true])
  } finally {
    for (const d of [from, to]) rmSync(d, { recursive: true, force: true })
  }
})
test('another project with a history of its own is left alone, and so is this one', () => {
  const [from, to] = [place(), place()]
  try {
    for (const d of [from, to]) {
      git(d, 'init', '-q')
      writeFileSync(join(d, 'thesis.txt'), 'mine')
      git(d, 'add', '.')
    }
    writeFileSync(join(from, 'README.md'), 'r')
    for (const d of [to, from]) expect(() => copyTo(from, d, ['README.md'])).toThrow('not the public copy')
    expect(existsSync(join(to, 'thesis.txt')) && existsSync(join(from, 'thesis.txt'))).toBe(true)
  } finally {
    for (const d of [from, to]) rmSync(d, { recursive: true, force: true })
  }
})
test('something that was put in the public copy by hand stops it', () => {
  const [from, to] = [place(), place()]
  try {
    writeFileSync(join(from, 'README.md'), 'r')
    copyTo(from, to, ['README.md'])
    writeFileSync(join(to, 'diary.txt'), 'mine')
    expect(() => copyTo(from, to, ['README.md'])).toThrow('diary.txt')
  } finally {
    for (const d of [from, to]) rmSync(d, { recursive: true, force: true })
  }
})
test('files that were never public before are told', () => {
  const [from, to] = [place(), place()]
  try {
    writeFileSync(join(from, 'README.md'), 'r')
    expect(newFiles(to, ['README.md'])).toEqual(['README.md'])
    copyTo(from, to, ['README.md'])
    git(to, 'add', '.')
    git(to, 'commit', '-qm', 'x')
    expect(newFiles(to, ['README.md', 'src/diary.json'])).toEqual(['src/diary.json'])
  } finally {
    for (const d of [from, to]) rmSync(d, { recursive: true, force: true })
  }
})
test('a folder with something else in it is left alone', () => {
  const [from, to] = [place(), place()]
  try {
    writeFileSync(join(from, 'README.md'), 'r')
    writeFileSync(join(to, 'mine.txt'), 'mine')
    expect(() => copyTo(from, to, ['README.md'])).toThrow('not the public copy')
    expect(existsSync(join(to, 'README.md'))).toBe(false)
  } finally {
    for (const d of [from, to]) rmSync(d, { recursive: true, force: true })
  }
})
