import { expect, test } from 'vitest'
import { buyCage } from './cages'
import { CONFIG } from './config'
import { createHintPicker, hintsFor, keepBird, type Hint } from './hints'
import { newGame } from './newGame'
import { canSell } from './trade'
import { ITEM_IDS, type Bird, type Breed, type GameState } from './types'

/** A game in which nothing needs doing, and nothing can be bought. */
const calm = () => {
  const s = newGame('girl')
  s.coins = 0
  s.fox.comesOn = 1e6
  return s
}
const dog = (food: number, more = {}) => ({ ...{ id: 'dog-90', name: 'Buddy', sex: 'male' as const, born: false, ageDays: 24, food: 100, kept: false }, food, ...more })
const both = () => [dog(100), dog(100, { id: 'dog-91', name: 'Bella', sex: 'female' })]
const at = (s: GameState, newChicks: string[] = [], near = 'cage-1') => hintsFor(s, { newChicks, near })
const keys = (s: GameState, newChicks: string[] = []) => at(s, newChicks).map((h) => h.key)
const first = (s: GameState, newChicks: string[] = []) => at(s, newChicks)[0]
const add = (s: GameState, b: Partial<Bird> = {}, cage = 0) => {
  const bird: Bird = { ...s.cages[0].birds[0], id: `bird-${s.nextId++}`, name: 'Kiwi', original: false, place: 'young', ...b }
  s.cages[cage].birds.push(bird)
  return bird
}
const egg = (look = 'lovebird-green', progress = 0.2) => ({ id: 'egg-77', sex: 'male' as const, look, progress })
/** Six homes, with a bird in each. */
const six = (s: GameState) => {
  while (s.cages.length < 6) s.cages.push({ ...structuredClone(s.cages[0]), id: `cage-${s.cages.length + 1}`, birds: s.cages[0].birds.map((b) => ({ ...b, id: `bird-${s.nextId++}` })) })
}

test('a sick bird comes first, with the price when there is no medicine left', () => {
  const s = calm()
  s.cages[0].birds[0].sickDays = 0
  expect(first(s)).toEqual({ key: 'medicine:cage-1', text: 'Pip is sick. Give medicine.', urgent: true, go: { panel: 'cage', cageId: 'cage-1', step: 'medicine' } })
  s.stock.medicine = 0
  s.coins = 60
  expect(first(s)).toMatchObject({ text: 'Pip is sick. Buy medicine for 60 coins.', go: { step: 'medicine' } })
})
test('a weak bird is told apart by what it lacks, from health 50 down', () => {
  const s = calm()
  const [pip] = s.cages[0].birds
  Object.assign(pip, { health: 50, hunger: 45 })
  s.cages[0].feeder = 1
  expect(first(s)).toMatchObject({ key: 'weak:cage-1', text: 'Pip is weak and needs food. Press Feed.', urgent: true, go: { panel: 'cage', step: 'feed' } })
  Object.assign(pip, { hunger: 100, happiness: 45 })
  expect(first(s)).toMatchObject({ key: 'weak:cage-1', go: { step: 'play' } })
  pip.happiness = 100
  s.cages[0].droppings = 5
  expect(first(s)).toMatchObject({ key: 'weak:cage-1', go: { step: 'clean' } })
  s.cages[0].droppings = 0
  // Well cared for, it only needs time.
  expect(keys(s)).not.toContain('weak:cage-1')
  Object.assign(pip, { health: 51, hunger: 45 })
  expect(keys(s)).not.toContain('weak:cage-1')
})
test('an empty feeder or a bird under 40 asks for food, and the same for water', () => {
  const s = calm()
  s.cages[0].feeder = 0
  expect(first(s)).toMatchObject({ key: 'feed:cage-1', urgent: true, go: { panel: 'cage', cageId: 'cage-1', step: 'feed' } })
  s.cages[0].feeder = 1
  expect(keys(s)).not.toContain('feed:cage-1')
  s.cages[0].birds[0].hunger = 39
  expect(first(s).key).toBe('feed:cage-1')
  // It is eating already, and the feeder can hold no more.
  s.cages[0].feeder = 4
  expect(keys(s)).not.toContain('feed:cage-1')
  s.cages[0].bottle = 0
  expect(first(s)).toMatchObject({ key: 'water:cage-1', go: { step: 'water' } })
})
test('a hungry dog, a dirty cage and a sad bird, each from its own border', () => {
  const s = calm()
  Object.assign(s, { dogs: [dog(39)], bowl: 0 })
  s.stock.bones = 2
  expect(first(s)).toMatchObject({ key: 'dog', urgent: true, go: { panel: 'dog', step: 'fill' } })
  s.dogs[0].food = 40
  s.cages[0].droppings = 5
  expect(first(s)).toMatchObject({ key: 'clean:cage-1', urgent: true, go: { step: 'clean' } })
  s.cages[0].droppings = 4
  s.cages[0].birds[1].happiness = 39
  expect(first(s)).toMatchObject({ key: 'play:cage-1', text: 'Mango wants to play. Press Play.', urgent: true, go: { step: 'play' } })
  s.cages[0].birds[1].happiness = 40
  expect(at(s).some((h) => h.urgent)).toBe(false)
})
test('new chicks, and grown young that can be sold or kept', () => {
  const s = calm()
  const kiwi = add(s, { grown: false, ageDays: 0.1 })
  expect(first(s, ['cage-1'])).toMatchObject({ key: 'chicks:cage-1', urgent: false, go: { panel: 'nest', cageId: 'cage-1' } })
  expect(keys(s)).not.toContain(`grown:${kiwi.id}`)
  kiwi.grown = true
  expect(first(s)).toEqual({ key: `grown:${kiwi.id}`, text: 'Kiwi is grown up. Sell for 300 coins, or keep?', urgent: false, go: { panel: 'selling', step: `bird:${kiwi.id}` }, keep: kiwi.id })
  kiwi.look = 'lovebird-violet'
  expect(first(s).text).toContain('Sell for 450 coins')
  kiwi.gifted = true
  expect(keys(s)).not.toContain(`grown:${kiwi.id}`)
})
test('a kept bird is never asked about again, but can still be sold', () => {
  const s = calm()
  const kiwi = add(s)
  expect(keepBird(s, kiwi.id)).toEqual({ ok: true, message: 'Kiwi stays with you.' })
  expect(keys(s)).not.toContain(`grown:${kiwi.id}`)
  expect(canSell(s, kiwi.id).ok).toBe(true)
  expect(keepBird(s, 'bird-99').ok).toBe(false)
})
test('ten droppings are worth a walk, carried or still in a cage', () => {
  const s = calm()
  s.stock.droppings = 9
  expect(keys(s)).not.toContain('sell')
  s.stock.droppings = 10
  expect(first(s)).toMatchObject({ key: 'sell', text: 'You carry 10 droppings. Sell them for 100 coins.', go: { panel: 'selling', step: 'sell' } })
  s.stock.droppings = 0
  Object.assign(s.cages[0], { droppings: 4, basket: 6 })
  expect(first(s)).toMatchObject({ key: 'collect:cage-1', text: 'There are 10 droppings to collect. Press Clean.', go: { panel: 'cage', step: 'clean' } })
})
test('a bird on its own gets a mate once there are coins for it, or when it is free', () => {
  const s = calm()
  s.cages[0].birds.pop()
  expect(first(s)).toMatchObject({ key: 'mate:cage-1', text: 'Pip is alone. Your neighbor has a mate for free.', go: { panel: 'shop', step: 'mate:cage-1' } })
  s.lastMateGiftDay = s.day
  expect(keys(s)).not.toContain('mate:cage-1')
  s.coins = 400
  expect(first(s).text).toBe('Pip is alone. Find a mate for 400 coins.')
})
test('everything at once comes in the order of the design', () => {
  const s = calm()
  s.coins = 100_000
  s.cages[0].birds[0].sickDays = 0
  Object.assign(s.cages[0].birds[1], { health: 40, hunger: 10, thirst: 10, happiness: 10 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0, droppings: 10 })
  Object.assign(s, { dogs: [dog(1)], bowl: 0 })
  s.stock.droppings = 10
  s.cages.push({ ...structuredClone(s.cages[0]), id: 'cage-2', droppings: 0, feeder: 4, bottle: 4, birds: [{ ...s.cages[0].birds[1], id: 'bird-50', name: 'Solo', health: 100, hunger: 100, thirst: 100, happiness: 100 }] })
  const kiwi = add(s, { sickDays: null })
  const all = keys(s, ['cage-2'])
  expect(all.slice(0, 12)).toEqual(['medicine:cage-1', 'weak:cage-1', 'feed:cage-1', 'water:cage-1', 'dog', 'clean:cage-1', 'play:cage-1', 'chicks:cage-2', `grown:${kiwi.id}`, 'sell', 'mate:cage-2', 'buy:incubator'])
  expect(at(s, ['cage-2']).map((h) => h.urgent)).toEqual(all.map((_, i) => i < 7))
  expect(first(s).text).toBe('Pip in cage 1 is sick. Give medicine.')
})

// --- When something has run out
const hungry = () => {
  const s = calm()
  s.cages[0].feeder = 0
  s.stock.food = 0
  return s
}
test('without food the way leads to the shop, the table, the cage, or the neighbor', () => {
  const s = hungry()
  s.coins = 20
  expect(first(s)).toMatchObject({ key: 'feed:cage-1', text: 'The food is gone. Buy food for 20 coins.', urgent: true, go: { panel: 'shop', step: 'buy:food' } })
  s.coins = 19
  s.stock.droppings = 1
  expect(first(s)).toMatchObject({ key: 'feed:cage-1', text: 'The food is gone. Sell your droppings to buy food.', go: { panel: 'selling', step: 'sell' } })
  s.stock.droppings = 0
  s.cages[0].basket = 1
  expect(first(s)).toMatchObject({ key: 'feed:cage-1', text: 'The food is gone. Collect droppings to buy food.', go: { panel: 'cage', cageId: 'cage-1', step: 'clean' } })
  s.cages[0].basket = 0
  expect(first(s)).toMatchObject({ key: 'feed:cage-1', text: 'The food is gone. Your neighbor can help.', go: { panel: 'shop', step: 'help' } })
})
test('with no way to get food, the card still says something true', () => {
  const s = hungry()
  s.lastHelpDay = s.day
  expect(keys(s)).toEqual(['stuck', 'save:buy:cage'])
  expect(first(s)).toEqual({ key: 'stuck', text: 'Your neighbor can help again in about 3 minutes.', urgent: false, go: null })
  expect(at(s)[1]).toEqual({ key: 'save:buy:cage', text: 'Save for a second cage: 0 of 1,000 coins.', urgent: false, go: null })
  // A grown young bird is a way to coins.
  const kiwi = add(s)
  expect(first(s).key).toBe(`grown:${kiwi.id}`)
})

// --- What to buy next
const raised = (s: GameState, ...breeds: Breed[]) => void (s.raised = ['lovebird', ...breeds])
const wish = (s: GameState, coins = 1e6) => {
  s.coins = coins
  return at(s).filter((h) => h.key.startsWith('buy:') || h.key.startsWith('save:') || h.key.startsWith('room:') || h.key === 'well')
}
test('first a second cage, then the incubator, then a pair of eggs', () => {
  const s = calm()
  expect(wish(s, 1000)[0]).toEqual({ key: 'buy:cage', text: 'You can buy a second cage for 1,000 coins!', urgent: false, go: { panel: 'shop', step: 'buy:cage' } })
  // Whoever saves for a cage is not sent after something smaller.
  expect(wish(s, 999).map((h) => h.key)).toEqual(['save:buy:cage'])
  // Once it is put off, the next one follows.
  expect(wish(s, 1000).map((h) => h.key)).toEqual(['buy:cage', 'buy:incubator', 'save:buy:dog'])
  buyCage(Object.assign(s, { coins: 1000 }))
  expect(wish(s, 799).at(-1)!.text).toBe('Save for an incubator: 799 of 800 coins.')
  expect(wish(s)[0]).toMatchObject({ key: 'buy:incubator', go: { panel: 'shop', step: 'buy:incubator' } })
  s.incubator = { eggs: null }
  expect(wish(s)[0]).toMatchObject({ key: 'buy:eggs:budgie', text: 'You can buy two budgie eggs for 500 coins!', go: { panel: 'shop', step: 'buy:eggs:budgie' } })
})
test('a new species first needs a home of the right kind, and waits for the one before it', () => {
  const s = calm()
  s.incubator = { eggs: null }
  s.cages.push({ ...structuredClone(s.cages[0]), id: 'cage-2' })
  raised(s, 'budgie')
  expect(wish(s)[0]).toMatchObject({ key: 'buy:cage', text: 'You can buy a cage for cockatiels for 2,000 coins!' })
  raised(s, 'budgie', 'cockatiel', 'conure')
  expect(wish(s)[0]).toMatchObject({ key: 'buy:aviary', text: 'You can buy an aviary for African greys for 3,500 coins!', go: { step: 'buy:aviary' } })
  // While the eggs of a kind are warm, or its young grow, there is nothing to buy for it.
  raised(s)
  s.incubator = { eggs: { breed: 'budgie', cageId: 'cage-2', progress: 0.5, pair: [egg('budgie-green'), egg('budgie-blue')] } }
  expect(wish(s)[0].key).toBe('buy:dog')
})
test('then the dog, then upgrades for the nearest home from the cheapest up', () => {
  const s = calm()
  s.cages.push({ ...structuredClone(s.cages[0]), id: 'cage-2' })
  s.incubator = { eggs: null }
  raised(s, 'budgie', 'cockatiel', 'conure', 'africanGrey', 'macaw')
  expect(wish(s)[0]).toMatchObject({ key: 'buy:dog', text: 'You can buy a guard dog for 4,000 coins!', go: { panel: 'shop', step: 'buy:dog:male' } })
  Object.assign(s, { dogs: [dog(100)], bowl: 5 })
  s.cages[1].items = ['feeder2']
  const upgrades = hintsFor(s, { newChicks: [], near: 'cage-2' }).filter((h) => h.key.startsWith('buy:item:'))
  expect(upgrades[0]).toEqual({ key: 'buy:item:bottle2:cage-2', text: 'You can buy a second bottle for 100 coins!', urgent: false, go: { panel: 'upgrades', cageId: 'cage-2', step: 'item:bottle2' } })
  const prices = upgrades.map((h) => CONFIG.items[h.key.split(':')[2] as keyof typeof CONFIG.items].coins)
  expect(prices).toEqual([...prices].sort((a, b) => a - b))
  for (const c of s.cages) c.items = [...ITEM_IDS]
  // The second dog is for those who have all else.
  expect(wish(s)).toMatchObject([{ key: 'buy:dog2', text: 'You can buy a second dog for 4,000 coins!', go: { panel: 'shop', step: 'buy:dog:female' } }])
  s.dogs = both()
  expect(wish(s)).toEqual([{ key: 'well', text: 'All is well. Play with your birds!', urgent: false, go: null }])
})
test('with all six places taken it says how to make room, instead of a home that cannot be bought', () => {
  const s = calm()
  s.incubator = { eggs: null }
  six(s)
  Object.assign(s, { dogs: both(), bowl: 5 })
  for (const c of s.cages) c.items = [...ITEM_IDS]
  expect(wish(s)).toEqual([{ key: 'room:budgie', text: 'All six places are taken. To raise budgies, move the birds out of one home.', urgent: false, go: null }])
  // An empty home of the wrong kind can go.
  raised(s, 'budgie', 'cockatiel', 'conure')
  s.cages[3].birds = []
  expect(wish(s)[0]).toMatchObject({ key: 'room:africanGrey', text: 'To raise African greys, sell cage 4 and buy an aviary.', go: { panel: 'cage', cageId: 'cage-4', step: 'sellHome' } })
})
test('while there are eggs, it says how long they take', () => {
  const s = calm()
  s.cages[0].eggs = [egg()]
  expect(first(s)).toEqual({ key: 'wait', text: 'The eggs hatch in about 2 minutes. Play with your birds!', urgent: false, go: null })
  expect(keys(s)).toEqual(['wait', 'save:buy:cage'])
})
test('it never runs dry while the game goes on, and says nothing after it', () => {
  const s = calm()
  s.cages[0].birds = []
  expect(at(s).length).toBeGreaterThan(0)
  s.over = true
  expect(at(s)).toEqual([])
})

// --- Which one the card shows
const h = (key: string, urgent = false): Hint => ({ key, text: key, urgent, go: null })
test('a hint stays for 4 seconds, unless it is over or something urgent comes', () => {
  const p = createHintPicker()
  expect(p.pick([h('a'), h('b')], 1, 0)!.key).toBe('a')
  expect(p.pick([h('c'), h('a')], 1, 3999)!.key).toBe('a')
  expect(p.pick([h('c'), h('a')], 1, 4000)!.key).toBe('c')
  expect(p.pick([h('b')], 1, 4001)!.key).toBe('b')
  expect(p.pick([h('u', true), h('b')], 1, 4002)!.key).toBe('u')
  expect(p.pick([], 1, 4003)).toBeNull()
})
test('the words of a hint that stays are always the newest', () => {
  const p = createHintPicker()
  p.pick([h('a')], 1, 0)
  expect(p.pick([h('c'), { ...h('a'), text: 'new' }], 1, 10)!.text).toBe('new')
})
test('one that was put off comes back a game day later, and urgent ones cannot be put off', () => {
  const p = createHintPicker()
  p.pick([h('a'), h('b')], 1, 0)
  p.putOff('a', 1)
  expect(p.pick([h('a'), h('b')], 1.99, 1)!.key).toBe('b')
  expect(p.pick([h('a')], 1.99, 2)).toBeNull()
  expect(p.pick([h('a')], 2, 3)!.key).toBe('a')
  p.putOff('u', 2)
  expect(p.pick([h('u', true)], 2, 4)!.key).toBe('u')
})

// --- From the review
test('what is to be bought is always named', () => {
  const s = calm()
  s.coins = 30
  s.stock.treats = 0
  s.cages[0].birds[0].happiness = 20
  expect(first(s).text).toBe('Pip wants to play. Buy treats for 10 coins.')
  Object.assign(s, { dogs: [dog(5)], bowl: 0 })
  expect(first(s).text).toBe('Your dog Buddy is hungry. Buy bones for 30 coins.')
})
test('with every upgrade bought, all is not well while a bird goes without', () => {
  const s = calm()
  six(s)
  Object.assign(s, { incubator: { eggs: null }, dogs: both(), bowl: 5, lastHelpDay: s.day })
  raised(s, 'budgie', 'cockatiel', 'conure', 'africanGrey', 'macaw')
  for (const c of s.cages) c.items = [...ITEM_IDS]
  s.stock.treats = 0
  s.cages[0].birds[0].happiness = 20
  expect(at(s).map((h) => h.text)).toEqual(['Droppings will come soon. Sell them to buy treats.'])
  s.cages[0].birds[0].happiness = 100
  s.cages[0].birds[0].health = 45
  expect(at(s).map((h) => h.text)).toEqual(['Pip needs time to get well. Keep it fed and happy.'])
})
test('how to make room comes before waiting and saving', () => {
  const s = calm()
  s.incubator = { eggs: null }
  six(s)
  s.cages[0].eggs = [egg()]
  expect(keys(s)).toEqual(['room:budgie', 'wait', 'save:buy:dog'])
})

// --- The dog family
test('a new pup is worth a look, and a grown one is asked about until it is kept', () => {
  const s = calm()
  s.dogs = [...both(), dog(100, { id: 'dog-92', name: 'Coco', born: true, ageDays: 0 })]
  const hints = (newPup: string | null = null) => hintsFor(s, { newChicks: [], near: 'cage-1', newPup })
  expect(hints('dog-92')[0]).toEqual({ key: 'pup:dog-92', text: 'Your pup Coco was born! Say hello.', urgent: false, go: { panel: 'dog' } })
  expect(hints('dog-7').map((h) => h.key)).not.toContain('pup:dog-7')
  expect(hints().map((h) => h.key)).not.toContain('grown:dog-92')
  s.dogs[2].ageDays = 24
  expect(hints()[0]).toEqual({ key: 'grown:dog-92', text: 'Coco is grown up. Sell for 1,500 coins, or keep?', urgent: false, go: { panel: 'dog', step: 'sell:dog-92' }, keep: 'dog-92' })
  s.dogs[2].kept = true
  expect(hints().map((h) => h.key)).not.toContain('grown:dog-92')
})
test('the hungriest dog is named', () => {
  const s = calm()
  s.dogs = [dog(35), dog(12, { id: 'dog-91', name: 'Bella', sex: 'female' })]
  s.stock.bones = 2
  expect(first(s)).toMatchObject({ key: 'dog', text: 'Your dog Bella is hungry. Fill the bowl.' })
})
