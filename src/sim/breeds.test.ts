import { expect, test } from 'vitest'
import { BIRD_LOOKS } from '../world/bird/looks'
import { birdPrice, BREEDS, breedOf, childLook, commonLook, eggPrice, newName } from './breeds'
import { newGame } from './newGame'
import { chance } from './random'

const GREEN = 'lovebird-green'
const YELLOW = 'lovebird-lutino'
const VIOLET = 'lovebird-violet'
const rare = BREEDS.lovebird.colors.filter((c) => c.rare).map((c) => c.look)
const children = (mother: string, father: string) => {
  const s = newGame('girl', 42)
  return Array.from({ length: 10_000 }, () => childLook(s, mother, father))
}

test('the same seed gives the same chances', () => {
  const a = newGame('girl', 9)
  const b = newGame('boy', 9)
  const list = Array.from({ length: 100 }, () => chance(a))
  expect(Array.from({ length: 100 }, () => chance(b))).toEqual(list)
  expect(new Set(list).size).toBe(100)
  for (const x of list) {
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x).toBeLessThan(1)
  }
})
test('games started at nearly the same moment differ', () => {
  expect(chance(newGame('girl', 1_798_000_000_000))).not.toBe(chance(newGame('girl', 1_798_000_000_001)))
})
test('a young bird takes a parent color, or a rare one 1 time in 10', () => {
  const list = children(GREEN, YELLOW)
  const n = (looks: string[]) => list.filter((l) => looks.includes(l)).length
  expect(n(rare)).toBeGreaterThan(800)
  expect(n(rare)).toBeLessThan(1200)
  const share = n([GREEN]) / n([GREEN, YELLOW])
  expect(share).toBeGreaterThan(0.4)
  expect(share).toBeLessThan(0.6)
  expect(n([GREEN, YELLOW, ...rare])).toBe(10_000)
})
test('two violet parents have mostly violet young, and never a common color', () => {
  const list = children(VIOLET, VIOLET)
  expect(list.filter((l) => l === VIOLET).length).toBeGreaterThan(8800)
  expect(list.every((l) => rare.includes(l))).toBe(true)
  expect(new Set(list)).toEqual(new Set(rare))
})
test('rare colors cost half as much again', () => {
  const [bird] = newGame('girl').cages[0].birds
  expect(birdPrice({ ...bird, look: GREEN })).toBe(300)
  expect(birdPrice({ ...bird, look: VIOLET })).toBe(450)
})
test('every color can be drawn', () => {
  for (const c of Object.values(BREEDS).flatMap((b) => b.colors)) expect(BIRD_LOOKS[c.look]).toBeDefined()
})
test('living birds never share a name', () => {
  const s = newGame('girl')
  const [first] = s.cages[0].birds
  for (let i = 0; i < 60; i++) s.cages[0].birds.push({ ...first, id: `x${i}`, name: newName(s) })
  expect(new Set(s.cages[0].birds.map((b) => b.name)).size).toBe(62)
})

// --- Other species
test.each([
  ['budgie-green', 150, 450],
  ['budgie-lutino', 150, 675],
  ['cockatiel-grey', 250, 700],
  ['cockatiel-lutino', 250, 1050],
  ['cockatiel-whiteface', 250, 1050],
  ['conure-green-cheeked', 400, 1200],
  ['conure-sun', 400, 1800],
])('%s sells for %i as an egg and %i grown', (look, egg, grown) => {
  expect(eggPrice(look)).toBe(egg)
  expect(birdPrice({ ...newGame('girl').cages[0].birds[0], look })).toBe(grown)
})
test('young take a color of their own species, one in ten a rare one', () => {
  const s = newGame('girl', 3)
  const looks = Array.from({ length: 5000 }, () => childLook(s, 'cockatiel-grey', 'cockatiel-pearl'))
  expect(looks.every((l) => l.startsWith('cockatiel'))).toBe(true)
  const rare = looks.filter((l) => l === 'cockatiel-lutino' || l === 'cockatiel-whiteface').length / 5000
  expect(rare).toBeGreaterThan(0.08)
  expect(rare).toBeLessThan(0.12)
})
test('common colors belong to the species asked for', () => {
  const s = newGame('girl', 3)
  for (const breed of ['lovebird', 'budgie', 'cockatiel', 'conure'] as const)
    for (let i = 0; i < 20; i++) {
      const look = commonLook(s, breed)
      expect(BREEDS[breed].colors.find((c) => c.look === look)?.rare).toBe(false)
    }
})
test('a cage is known by the birds or eggs in it', () => {
  const [c] = newGame('girl').cages
  expect(breedOf(c)).toBe('lovebird')
  expect(breedOf({ ...c, birds: [] })).toBeNull()
  expect(breedOf({ ...c, birds: [], eggs: [{ id: 'egg-9', sex: 'male', look: 'conure-sun', progress: 0 }] })).toBe('conure')
})
