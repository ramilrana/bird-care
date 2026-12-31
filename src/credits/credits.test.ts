import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { filesOf, GARDEN, SOUND_IDS } from '../sound/sounds'
import { creditsPage } from '../../tools/write-credits.mjs'
import { CREDITS } from './credits'

const text = (p: string) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n')

test('every published model and sound is in the credits, and nothing that is gone', () => {
  const files = new Set(CREDITS.flatMap((c) => c.files ?? []))
  const there = [...readdirSync('public/models').filter((f) => !f.endsWith('.md')).map((f) => `models/${f}`), ...[...SOUND_IDS.flatMap(filesOf), GARDEN.file].map((f) => `sounds/${f}`)]
  expect([...files].sort()).toEqual(there.sort())
})
test('work under a Creative Commons Attribution license is named fully, with what was changed', () => {
  const named = CREDITS.filter((c) => c.license.includes('Attribution'))
  expect(named.map((c) => c.by).sort()).toEqual(['Fernanda Tisell', 'nicStage', 'pxltiger'])
  for (const c of named) {
    expect(c.title && c.url && c.changed, c.what).toBeTruthy()
    expect(c.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/')
  }
})
test('the full text of the MIT licenses is published with the game', () => {
  const mit = CREDITS.filter((c) => c.license === 'MIT')
  expect(mit).toHaveLength(2)
  for (const c of mit) expect(existsSync(`public/${c.licenseUrl}`), c.what).toBe(true)
  expect(text('public/licenses/three.txt')).toBe(text('node_modules/three/LICENSE'))
})
test('the full text of the Apache license goes with the Android app', () => {
  const apache = CREDITS.filter((c) => c.license === 'Apache 2.0')
  expect(apache.map((c) => c.what)).toEqual(['Android app'])
  expect(text(`public/${apache[0].licenseUrl}`)).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION')
})
test('CREDITS.md is made from the same list', () => {
  expect(text('CREDITS.md'), 'run: node tools/write-credits.mjs').toBe(creditsPage(CREDITS))
})
