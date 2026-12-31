import { expect, test } from 'vitest'
import { advance } from './advance'
import { newGame } from './newGame'
import { cleanliness } from './types'

/** Clean and happy, so only food and water matter. */
const keepWell = (s: ReturnType<typeof newGame>) => {
  s.cages[0].droppings = 0
  for (const b of s.cages[0].birds) b.happiness = 100
}

test('a new game starts as designed', () => {
  const s = newGame('girl')
  expect(s.coins).toBe(500)
  expect(s.stock).toEqual({ food: 10, water: 10, treats: 5, medicine: 1, bones: 0, droppings: 0 })
  expect(s.cages).toHaveLength(1)
  expect(s.cages[0]).toMatchObject({ id: 'cage-1', feeder: 4, bottle: 4, droppings: 0 })
  expect(s.cages[0].birds.map((b) => [b.name, b.sex, b.look, b.original])).toEqual([
    ['Pip', 'male', 'lovebird-green', true],
    ['Mango', 'female', 'lovebird-lutino', true],
  ])
})
test('after a day a pair has used two portions, lost some joy and left two droppings', () => {
  const s = newGame('girl')
  advance(s, 1.01)
  const [c] = s.cages
  expect(c.feeder).toBeCloseTo(1.98, 1)
  expect(c.bottle).toBeCloseTo(1.98, 1)
  expect(c.birds[0].hunger).toBeGreaterThan(99)
  expect(c.birds[0].happiness).toBeCloseTo(74.75, 1)
  expect(c.droppings).toBe(2)
  expect(s.day).toBeCloseTo(1.01)
})
test('hunger only falls once the feeder is empty', () => {
  const s = newGame('girl')
  advance(s, 2.5)
  expect(s.cages[0].feeder).toBe(0)
  expect(s.cages[0].birds[0].hunger).toBeCloseTo(50, 0)
  // A little is lost to the droppings nobody cleaned.
  expect(s.cages[0].birds[0].health).toBeGreaterThan(98)
})
test('health falls when a bird is starving and parched', () => {
  const s = newGame('girl')
  for (let i = 0; i < 40; i++) {
    keepWell(s)
    advance(s, 0.1)
  }
  const b = s.cages[0].birds[0]
  expect(b.hunger).toBe(0)
  expect(b.thirst).toBe(0)
  expect(b.health).toBeCloseTo(50, 0)
})
test('neglected birds die on day five, their young soon after, and the game ends once', () => {
  const s = newGame('girl')
  const events = advance(s, 5.1)
  const died = () => events.flatMap((e) => (e.type === 'died' ? [e.name] : []))
  expect(died().sort()).toEqual(['Mango', 'Pip'])
  events.push(...advance(s, 1))
  expect(died()).toHaveLength(4)
  expect(events.filter((e) => e.type === 'gameOver')).toHaveLength(1)
  expect(s.over).toBe(true)
  expect(s.cages[0].birds).toEqual([])
})
test('thirst alone is half as deadly', () => {
  const s = newGame('girl')
  for (let i = 0; i < 50; i++) {
    s.cages[0].feeder = 4
    keepWell(s)
    advance(s, 0.1)
  }
  expect(s.cages[0].birds[0].health).toBeCloseTo(50, 0)
})
test('a cared-for bird heals', () => {
  const s = newGame('girl')
  s.cages[0].birds[0].health = 40
  advance(s, 1)
  expect(s.cages[0].birds[0].health).toBeCloseTo(60, 0)
})
test('health warnings come once each on the way down', () => {
  const s = newGame('girl')
  const b = s.cages[0].birds[0]
  Object.assign(b, { health: 60, hunger: 0, thirst: 0 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  const events = Array.from({ length: 80 }, () => advance(s, 0.01)).flat()
  expect(b.health).toBeCloseTo(20, 0)
  expect(events.filter((e) => e.type === 'healthWarning' && e.birdId === b.id).map((e) => e.type === 'healthWarning' && e.level)).toEqual([50, 25])
})
test('a cage holds at most ten droppings', () => {
  const s = newGame('girl')
  for (let i = 0; i < 6; i++) {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4 })
    advance(s, 1)
  }
  expect(s.cages[0].droppings).toBe(10)
  expect(cleanliness(s.cages[0])).toBe(0)
})
test('nothing happens after game over', () => {
  const s = newGame('girl')
  advance(s, 7)
  expect(s.over).toBe(true)
  const before = structuredClone(s)
  expect(advance(s, 5)).toEqual([])
  expect(s).toEqual(before)
})
test('many small steps match one big step', () => {
  const one = newGame('boy')
  const many = newGame('boy')
  advance(one, 2.5)
  for (let i = 0; i < 1000; i++) advance(many, 0.0025)
  const values = (s: typeof one) => [s.day, s.cages[0].feeder, ...s.cages[0].birds.flatMap((b) => [b.hunger, b.thirst, b.happiness, b.health])]
  values(one).forEach((v, i) => expect(Math.abs(v - values(many)[i])).toBeLessThan(0.5))
})
