import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { accountsProblem, checkFiles, listFiles, outDir, writeWorker } from './offline-files.mjs'

const folder = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'birds-'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const GOOD = { 'index.html': 'page', 'models/fox.bcp': 'fox', 'licenses/three.txt': 'MIT', 'assets/a.js': 'game' }

test('every file is kept, with a mark that changes when it does, and the page goes by its address', () => {
  const dir = folder(GOOD)
  const before = listFiles(dir)
  expect(Object.keys(before).sort()).toEqual(['', 'assets/a.js', 'licenses/three.txt', 'models/fox.bcp'])
  writeFileSync(join(dir, 'models/fox.bcp'), 'another fox')
  const after = listFiles(dir)
  expect(after['models/fox.bcp']).not.toBe(before['models/fox.bcp'])
  expect(after['assets/a.js']).toBe(before['assets/a.js'])
})
test('what the game itself never uses is not kept on phones', () => {
  expect(Object.keys(listFiles(folder({ ...GOOD, '404.html': 'x', 'icons/share.jpg': 'x', 'icons/icon-512.png': 'x', 'icons/icon-192.png': 'x' }))).sort()).toEqual(['', 'assets/a.js', 'icons/icon-192.png', 'licenses/three.txt', 'models/fox.bcp'])
})
test('the worker is written with the list, and is not in it', () => {
  const dir = folder(GOOD)
  writeWorker(dir)
  writeWorker(dir)
  const code = readFileSync(join(dir, 'sw.js'), 'utf8')
  expect(code).toContain('"models/fox.bcp":')
  expect(code).not.toContain('__FILES__')
  expect(code).not.toContain('"sw.js":')
})
test('nothing that must stay on the laptop is published', () => {
  expect(checkFiles(folder({ ...GOOD, '404.html': 'x', 'sw.js': 'x', 'manifest.webmanifest': '{}' }))).toEqual([])
  const bad = { 'speed.html': 'x', 'assets-src/dog.glb': 'x', 'models/dog.glb': 'x', 'sounds/a.wav': 'x', 'assets/b.js': 'has("practice")', 'assets/c.js.map': 'x', 'models/old-dog.glb': 'x', 'sounds/raw.flac': 'x', 'sounds/budgie-original.mp3': 'x', 'dev/speed.html': 'x', 'notes.md': 'x' }
  for (const [name, text] of Object.entries(bad)) expect(checkFiles(folder({ ...GOOD, [name]: text })), name).toHaveLength(1)
})

test('accounts are not in the game of real players before all is settled', () => {
  const REAL = 'https://bird-care-garden.pages.dev'
  const url = 'https://accounts.example'
  expect(accountsProblem({ SITE_URL: REAL })).toBe('')
  expect(accountsProblem({ SITE_URL: 'https://bird-care-trial.pages.dev', ACCOUNTS_URL: url })).toBe('')
  expect(accountsProblem({ ACCOUNTS_URL: url })).toBe('')
  expect(accountsProblem({ SITE_URL: REAL, ACCOUNTS_URL: url })).toMatch(/not for real players/)
  expect(accountsProblem({ SITE_URL: `${REAL}/`, ACCOUNTS_URL: url })).toMatch(/not for real players/)
  expect(accountsProblem({ SITE_URL: REAL, ACCOUNTS_URL: url, ACCOUNTS_READY: 'yes' })).toMatch(/MAKER/)
  expect(accountsProblem({ SITE_URL: REAL, ACCOUNTS_URL: url, ACCOUNTS_READY: 'yes' }, 'somebody')).toBe('')
  // What is only for trying never lies where the owner takes the game from.
  expect([outDir({}), outDir({ SITE_URL: REAL }), outDir({ SITE_URL: `${REAL}/`, ACCOUNTS_URL: url })]).toEqual(['dist', 'dist', 'dist'])
  expect([outDir({ ACCOUNTS_URL: url }), outDir({ SITE_URL: 'https://bird-care-trial.pages.dev', ACCOUNTS_URL: url })]).toEqual(['dist-trial', 'dist-trial'])
  expect(accountsProblem({ ACCOUNTS_URL: 'http://accounts.example' })).toMatch(/https/)
  expect(accountsProblem({ ACCOUNTS_URL: 'https://accounts.example/' })).toMatch(/slash/)
})
test('a game that should have no accounts has no trace of them', () => {
  const dir = folder({ ...GOOD, 'assets/b.js': 'x("bird-care.account")' })
  expect(checkFiles(dir)).toHaveLength(1)
  expect(checkFiles(dir, true)).toEqual([])
})
