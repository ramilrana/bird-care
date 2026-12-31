import { expect, test } from 'vitest'
import { advance } from './advance'
import { breedingBlock, newBird, room } from './breeding'
import { newGame } from './newGame'
import type { GameState } from './types'

const live = (s: GameState, days: number) => {
  let most = 0
  for (let i = 0; i < days * 100; i++) {
    for (const c of s.cages) {
      Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
      c.birds.forEach((b) => (b.happiness = 100))
    }
    advance(s, 0.01)
    most = Math.max(most, s.cages[0].birds.length + s.cages[0].eggs.length)
  }
  return most
}
const withYoung = (n: number) => {
  const s = newGame('girl', 4)
  for (let i = 0; i < n; i++) s.cages[0].birds.push(newBird(s, { sex: i % 2 ? 'male' : 'female', look: 'lovebird-green', place: 'young', grown: true, gifted: false, ageDays: 3 }))
  return s
}

test('a pair lays while two grown young are still at home', () => {
  const s = withYoung(2)
  expect(breedingBlock(s.cages[0])).toBeNull()
  live(s, 1.7)
  expect(s.cages[0].eggs).toHaveLength(2)
  expect(breedingBlock(s.cages[0])).toBe('eggsFirst')
})
test('there must be room for both eggs', () => {
  const s = withYoung(3)
  expect(room(s.cages[0])).toBe(1)
  expect(breedingBlock(s.cages[0])).toBe('cageFull')
  live(s, 3)
  expect(s.cages[0].eggs).toEqual([])
})
test('a pair left to itself fills the cage to six and stops', () => {
  const s = newGame('girl', 4)
  s.fox.comesOn = 1e6
  expect(live(s, 20)).toBe(6)
  expect(s.cages[0].birds).toHaveLength(6)
  expect(breedingBlock(s.cages[0])).toBe('cageFull')
})
test('there are never more than two eggs, or two chicks, at once', () => {
  const s = newGame('girl', 4)
  s.fox.comesOn = 1e6
  for (let i = 0; i < 200; i++) {
    live(s, 0.1)
    expect(s.cages[0].eggs.length).toBeLessThanOrEqual(2)
    expect(s.cages[0].birds.filter((b) => !b.grown).length).toBeLessThanOrEqual(2)
  }
})
