import { expect, test } from 'vitest'
import { readSaveFile, writeSaveFile } from '../save/file'
import { advance } from './advance'
import { birdPrice, childLook, eggPrice, isRare } from './breeds'
import { buyCage, cageOffer, homeName, moveBird } from './cages'
import { buyEggs, buyIncubator, eggOffer, unlocked } from './incubator'
import { newGame } from './newGame'
import { mateOffer } from './trade'
import type { GameState } from './types'

const rich = () => {
  const s = newGame('girl')
  s.coins = 100_000
  s.fox.comesOn = 1e6
  return s
}
const macaw = (s: GameState, id = 'bird-70') => ({ ...s.cages[0].birds[0], id, name: 'Rio', breed: 'macaw' as const, look: 'macaw-scarlet', original: false })

test('an aviary costs 3,500 coins each time, and shares the places with the cages', () => {
  const s = rich()
  expect(cageOffer(s, 'aviary')).toEqual({ number: 2, coins: 3500 })
  expect(buyCage(s, 'aviary')).toEqual({ ok: true, message: 'Aviary 2 is ready.' })
  expect(s.cages.map((c) => c.id)).toEqual(['cage-1', 'aviary-2'])
  // Aviaries do not make cages dearer.
  expect(cageOffer(s)).toEqual({ number: 3, coins: 1000 })
  buyCage(s)
  expect(cageOffer(s, 'aviary')).toEqual({ number: 4, coins: 3500 })
  for (let i = 0; i < 3; i++) buyCage(s, 'aviary')
  expect(cageOffer(s)).toBeNull()
  expect(buyCage(s, 'aviary').message).toBe('There is no free place. Sell an empty one first.')
  expect([homeName('cage-1'), homeName('aviary-4')]).toEqual(['cage 1', 'aviary 4'])
})
test('big parrots live only in an aviary, and small birds only in a cage', () => {
  const s = rich()
  buyCage(s, 'aviary')
  buyCage(s)
  buyCage(s, 'aviary')
  s.cages[1].birds.push(macaw(s))
  expect(moveBird(s, 'bird-1', 'aviary-4').message).toBe('Lovebirds live in a cage.')
  expect(moveBird(s, 'bird-70', 'cage-3').message).toBe('Macaws need an aviary.')
  expect(moveBird(s, 'bird-70', 'aviary-4')).toEqual({ ok: true, message: 'Rio has moved to aviary 4.' })
})
test('greys open after conures, macaws after greys, and their eggs need an empty aviary', () => {
  const s = rich()
  buyIncubator(s)
  expect(eggOffer(s, 'africanGrey')).toEqual({ coins: 2500, reason: 'Raise a conure first.' })
  expect(eggOffer(s, 'macaw')).toEqual({ coins: 3800, reason: 'Raise an African grey first.' })
  s.raised = ['conure']
  expect(unlocked(s, 'africanGrey')).toBe(true)
  buyCage(s)
  expect(eggOffer(s, 'africanGrey').reason).toBe('You need an empty aviary for the chicks.')
  buyCage(s, 'aviary')
  expect(buyEggs(s, 'africanGrey').message).toBe('Two African grey eggs are warm in the incubator. Aviary 3 waits for them.')
  for (let i = 0; i < 160; i++) {
    for (const c of s.cages) Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
    advance(s, 0.02)
  }
  expect(s.cages[2].birds.map((b) => [b.breed, b.grown])).toEqual([['africanGrey', true], ['africanGrey', true]])
  expect(unlocked(s, 'macaw')).toBe(true)
  // Small eggs do not go into an aviary.
  s.cages[1].birds.push({ ...s.cages[0].birds[0], id: 'bird-90', name: 'X' })
  s.cages[2].birds = []
  expect(eggOffer(s, 'budgie').reason).toBe('You need an empty cage for the chicks.')
})
test('prices of the big parrots', () => {
  const s = rich()
  const b = macaw(s)
  expect([eggPrice('african-grey'), eggPrice('macaw-scarlet')]).toEqual([650, 950])
  expect([birdPrice({ ...b, look: 'african-grey' }), birdPrice(b), birdPrice({ ...b, look: 'macaw-green-winged' })]).toEqual([1900, 2800, 4200])
  s.cages[0].birds = [b]
  expect(mateOffer(s, 'cage-1')!.price).toBe(3700)
})
test('young greys are always grey, as there is no rare one', () => {
  const s = rich()
  expect(new Set(Array.from({ length: 200 }, () => childLook(s, 'african-grey', 'african-grey')))).toEqual(new Set(['african-grey']))
  expect(isRare('african-grey')).toBe(false)
})
const file = (change: (s: GameState) => void) => {
  const s = rich()
  buyCage(s, 'aviary')
  s.cages[1].birds.push(macaw(s, 'bird-2000'))
  s.nextId = 3000
  s.fox.comesOn = 5
  change(s)
  return readSaveFile(writeSaveFile(s, 1))
}
test('a save file with an aviary opens, and one that mixes homes is refused', () => {
  expect(file(() => {})?.cages[1].id).toBe('aviary-2')
  expect(file((s) => (s.cages[1].id = 'cage-2'))).toBeNull()
  expect(file((s) => (s.cages[1].birds = [{ ...s.cages[0].birds[0], id: 'bird-2001' }]))).toBeNull()
  expect(file((s) => (s.cages[0].id = 'aviary-1'))).toBeNull()
  expect(file((s) => s.cages.push({ ...s.cages[1], id: 'cage-2', birds: [] }))).toBeNull()
  expect(file((s) => (s.cages[1].id = 'aviary-7'))).toBeNull()
})
