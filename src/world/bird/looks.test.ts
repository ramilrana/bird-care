import { expect, test } from 'vitest'
import * as THREE from 'three'
import { BIRD_LOOKS, SPECIES, type BirdLook } from './looks'

const looks = Object.values(BIRD_LOOKS)

test('every species comes in at least one color, and lovebirds and cockatiels in several', () => {
  const count = (s: string) => looks.filter((l) => l.species === s).length
  for (const s of Object.keys(SPECIES)) expect(count(s), s).toBeGreaterThan(0)
  expect(count('lovebird')).toBeGreaterThanOrEqual(4)
  expect(count('cockatiel')).toBeGreaterThanOrEqual(3)
  expect(count('macaw')).toBeGreaterThanOrEqual(2)
})
test('no two birds share a name', () => {
  expect(new Set(looks.map((l) => l.label)).size).toBe(looks.length)
})
test('birds have their real relative sizes', () => {
  const s = (k: keyof typeof SPECIES) => SPECIES[k].size
  expect(s('budgie')).toBeLessThan(s('lovebird'))
  expect(s('lovebird')).toBeLessThan(s('cockatiel'))
  expect(s('cockatiel')).toBeLessThan(s('africanGrey'))
  expect(s('africanGrey')).toBeLessThan(s('macaw'))
})
test('only cockatiels have a crest, and macaws have the longest tail', () => {
  for (const [k, v] of Object.entries(SPECIES)) expect(v.crest > 0, k).toBe(k === 'cockatiel')
  const longest = Object.entries(SPECIES).sort((a, b) => b[1].size * b[1].tail - a[1].size * a[1].tail)[0][0]
  expect(longest).toBe('macaw')
})
test.each(looks.map((l) => [l.label, l] as [string, BirdLook]))('%s has a color everywhere', (_label, l) => {
  const ok = (c: THREE.Color) => [c.r, c.g, c.b].every((v) => Number.isFinite(v) && v >= 0 && v <= 1.0001)
  for (let t = 0; t <= 1; t += 0.1)
    for (let f = -1; f <= 1; f += 0.25) {
      expect(ok(l.body(t, f))).toBe(true)
      expect(ok(l.wing(t, f))).toBe(true)
      const n = new THREE.Vector3(f, t * 2 - 1, 1 - t).normalize()
      const h = l.head(n)
      expect(h === null || ok(h)).toBe(true)
    }
  for (let i = 0; i <= 1; i += 0.125) expect(ok(l.quill(i)) && ok(l.tail(i))).toBe(true)
})
