import { expect, test } from 'vitest'
import { freshGoals } from '../sim/goals'
import { newGame } from '../sim/newGame'
import { createSaveStore, isState, KEY } from './save'
import { upgradeSave } from './upgrade'

const bird = (id: string, name: string, sex: string, look: string) => ({ id, name, breed: 'lovebird', look, sex, ageDays: 37.4, original: true, hunger: 90, thirst: 91, happiness: 55, health: 100, droppingProgress: 0.4 })
const DOG = { id: 'dog-90', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 100, kept: false }
/** A game as stage 1 saved it. */
const stage1 = () => ({
  version: 1,
  gender: 'girl',
  day: 7.4,
  coins: 312,
  coinsEarned: 96,
  stock: { food: 8, water: 6, treats: 2, medicine: 1, droppings: 3 },
  cages: [{ id: 'cage-1', feeder: 1.5, bottle: 2.5, droppings: 2, birds: [bird('bird-1', 'Pip', 'male', 'lovebird-green'), bird('bird-2', 'Mango', 'female', 'lovebird-lutino')] }],
  graceDays: 0,
  lastHelpDay: null,
  over: false,
})
const load = (state: unknown) => {
  const text = JSON.stringify({ savedAt: 5, session: 'old', state })
  const disk = { getItem: (k: string) => (k === KEY ? text : null), setItem() {}, removeItem() {} }
  return createSaveStore(disk as unknown as Storage, 'new').load()
}

test('a stage 1 game opens with nothing lost', () => {
  const old = stage1()
  const s = load(old)!.state
  expect(s).toMatchObject({ ...old, version: 10, birdsRaised: 0, lastMateGiftDay: null })
  for (const b of s.cages[0].birds) expect(b).toMatchObject({ place: 'parent', grown: true, gifted: false, sickDays: null })
  expect(s.cages[0]).toMatchObject({ eggs: [], laying: 0, items: [] })
})
test('upgrading the same save twice gives the same game', () => {
  expect(upgradeSave(stage1())).toEqual(upgradeSave(stage1()))
})
test('ids given out later do not repeat the first birds', () => {
  expect((upgradeSave(stage1()) as { nextId: number }).nextId).toBeGreaterThan(2)
})
test('anything that is not a version 1 game is left alone', () => {
  for (const x of [null, 7, 'text', {}, { version: 6 }, { version: 1 }, { version: 1, cages: [null] }, { version: 3 }, { version: 3, cages: 'none' }, { version: 3, cages: [null, { birds: 7 }, { birds: [null] }] }, { version: 4 }, { version: 4, stock: null, day: 'x' }]) expect(() => upgradeSave(x)).not.toThrow()
  expect(upgradeSave({ version: 10 })).toEqual({ version: 10 })
  for (const x of [{ version: 7 }, { version: 7, cages: [null, { birds: [null] }] }]) expect(() => upgradeSave(x)).not.toThrow()
})
const upgraded = (change: (s: any) => void) => {
  const s = upgradeSave(stage1())
  change(s)
  return s
}
test.each([
  ['a version from the future', (s: any) => (s.version = 99)],
  ['a negative laying time', (s: any) => (s.cages[0].laying = -1)],
  ['an egg without a color', (s: any) => (s.cages[0].eggs = [{ id: 'egg-1', sex: 'male', progress: 0 }])],
  ['an egg that is neither male nor female', (s: any) => (s.cages[0].eggs = [{ id: 'egg-1', sex: 'x', look: 'lovebird-green', progress: 0 }])],
  ['no eggs list', (s: any) => delete s.cages[0].eggs],
  ['a sickness of less than nothing', (s: any) => (s.cages[0].birds[0].sickDays = -1)],
  ['a sickness that is not a number', (s: any) => (s.cages[0].birds[0].sickDays = 'very')],
  ['no word on sickness', (s: any) => delete s.cages[0].birds[0].sickDays],
  ['the same item twice', (s: any) => (s.cages[0].items = ['swing', 'swing'])],
  ['an unknown item', (s: any) => (s.cages[0].items = ['piano'])],
  ['no items list', (s: any) => delete s.cages[0].items],
  ['no fox', (s: any) => delete s.fox],
  ['a fox that is not due on any day', (s: any) => (s.fox.comesOn = null)],
  ['a fox with a broken visit', (s: any) => (s.fox.visit = { left: 'soon' })],
  ['a dog without a name', (s: any) => (s.dogs = [{ ...DOG, name: undefined }])],
  ['a dog fed twice over', (s: any) => (s.dogs = [{ ...DOG, food: 200 }])],
  ['four dogs', (s: any) => (s.dogs = [1, 2, 3, 4].map((n) => ({ ...DOG, id: `dog-${n}` })))],
  ['a pup more than ready', (s: any) => (s.pup = 1.5)],
  ['no dogs list', (s: any) => delete s.dogs],
  ['a fox hit nine times', (s: any) => (s.fox.visit = { cageId: 'cage-1', left: 0.5, hits: 9, guarded: 0, out: 0 })],
  ['an overfull bowl', (s: any) => (s.bowl = 11)],
  ['no bowl', (s: any) => delete s.bowl],
  ['no bones', (s: any) => delete s.stock.bones],
  ['no seed', (s: any) => delete s.seed],
  ['a bird without a place', (s: any) => delete s.cages[0].birds[0].place],
])('%s counts as damaged', (_, change) => expect(load(upgraded(change))).toBeNull())
test('a stage 2 game with eggs loads', () => {
  const s = upgraded((x) => (x.cages[0].eggs = [{ id: 'egg-3', sex: 'male', look: 'lovebird-green', progress: 0.5 }]))
  expect(load(s)!.state).toEqual(s)
})
test('a stage 2 game with eggs and young keeps them, and gets a place for the player name and quiz', () => {
  const two = { ...(upgradeSave({ ...stage1() }) as any), version: 2 }
  delete two.playerName
  delete two.quiz
  two.cages[0].eggs = [{ id: 'egg-9', sex: 'male', look: 'lovebird-violet', progress: 0.4 }]
  const s = load(two)!.state
  expect(s).toMatchObject({ ...two, version: 10, playerName: '', quiz: { lastPaidDay: null, right: [], wrong: [] } })
})
test('a stage 3 game keeps everything, with nobody sick and nothing bought', () => {
  const three = { ...(upgradeSave(stage1()) as any), version: 3, playerName: 'Ana', coins: 77 }
  for (const c of three.cages) {
    delete c.items
    for (const b of c.birds) delete b.sickDays
  }
  const s = load(three)!.state
  expect(s).toMatchObject({ ...three, version: 10 })
  expect(s.cages[0].items).toEqual([])
  expect(s.cages[0].birds.every((b) => b.sickDays === null)).toBe(true)
})
test.each([
  ['a player name that is not text', (s: any) => (s.playerName = 5)],
  ['a broken quiz', (s: any) => (s.quiz = { right: 'all' })],
])('%s counts as damaged', (_, change) => expect(load(upgraded(change))).toBeNull())
test('a stage 4 game keeps everything, with no dog, and a fox due in 5 to 12 minutes', () => {
  const four = { ...(upgradeSave(stage1()) as any), version: 4, coins: 88 }
  for (const k of ['fox', 'dogs', 'pup', 'bowl']) delete four[k]
  delete four.stock.bones
  four.cages[0].items = ['swing']
  const s = load(structuredClone(four))!.state
  expect(s).toMatchObject({ ...four, version: 10, dogs: [], pup: 0, bowl: 0, fox: { visit: null } })
  expect(s.stock.bones).toBe(0)
  expect(s.fox.comesOn - s.day).toBeGreaterThanOrEqual(2)
  expect(s.fox.comesOn - s.day).toBeLessThanOrEqual(4.8)
  const fresh = load({ ...structuredClone(four), day: 0.1 })!.state
  expect(fresh.fox.comesOn).toBeGreaterThanOrEqual(3.2)
})
const five = (visit: unknown) => {
  const { incubator, raised, guide, ...s } = newGame('girl', 4) as any
  return { ...s, version: 5, coins: 77, fox: { comesOn: 9, visit } }
}
/** What this version added is taken out again. */
const plain = (s: any) => {
  for (const c of s.cages) {
    delete c.basket
    for (const b of c.birds) for (const k of ['kept', 'petting']) delete b[k]
  }
  for (const k of ['gift', 'goals', 'album']) delete s[k]
  return s
}
const added = (s: any) => ({ ...s, gift: { last: null, next: 0 }, goals: freshGoals(), album: ['lovebird-green', 'lovebird-lutino'], cages: s.cages.map((c: any) => ({ ...c, basket: 0, birds: c.birds.map((b: any) => ({ ...b, kept: false, petting: { day: 0, times: 0 } })) })) })
test('a stage 5 game keeps everything, with no incubator and nothing raised', () => {
  const old = plain(five(null))
  const s = upgradeSave(structuredClone(old))
  expect(isState(s)).toBe(true)
  expect(s).toEqual({ ...added(old), version: 10, incubator: null, raised: [], guide: null })
  expect(upgradeSave(s)).toEqual(s)
})
test('a fox that was out is at the first cage', () => {
  const s = upgradeSave(five({ left: 0.4, hits: 1, guarded: 0, out: 0.2 })) as any
  expect(isState(s)).toBe(true)
  expect(s.fox.visit).toEqual({ cageId: 'cage-1', left: 0.4, hits: 1, guarded: 0, out: 0.2 })
})
test('a game from stage 6 keeps everything, and is not taught again', () => {
  const { guide, ...old } = plain({ ...newGame('girl', 4), version: 6, coins: 77 })
  const s = upgradeSave(structuredClone(old))
  expect(isState(s)).toBe(true)
  expect(s).toEqual({ ...added(old), version: 10, guide: null })
})
test('a game from stage 7 keeps everything, with an empty basket and no bird marked to keep', () => {
  const old = plain({ ...newGame('girl', 4), version: 7, coins: 77, guide: ['sell', 'end'] })
  const s = upgradeSave(structuredClone(old))
  expect(isState(s)).toBe(true)
  expect(s).toEqual({ ...added(old), version: 10 })
})
test.each([
  ['no basket', (s: any) => delete s.cages[0].basket],
  ['a basket of less than nothing', (s: any) => (s.cages[0].basket = -1)],
  ['no word on keeping a bird', (s: any) => delete s.cages[0].birds[0].kept],
])('%s counts as damaged in this version', (_, change) => expect(isState(upgraded(change))).toBe(false))

// --- Version 9: gift, goals, album and petting
const eight = (change: (s: any) => void = () => {}) => {
  const s = structuredClone(newGame('girl', 4)) as any
  for (const k of ['gift', 'goals', 'album']) delete s[k]
  for (const b of s.cages[0].birds) delete b.petting
  Object.assign(s, { version: 8, coins: 77 })
  change(s)
  return s
}
test('a game from version 8 finds the colors of its grown birds in the album, without pay', () => {
  const old = eight((s) => {
    const [pip] = s.cages[0].birds
    s.cages[0].birds.push({ ...pip, id: 'bird-7', name: 'Violet', look: 'lovebird-violet', original: false }, { ...pip, id: 'bird-8', name: 'Twin', original: false }, { ...pip, id: 'bird-9', name: 'Tiny', look: 'lovebird-dutch-blue', original: false, grown: false })
  })
  const s = upgradeSave(structuredClone(old)) as any
  expect(isState(s)).toBe(true)
  expect(s).toMatchObject({ version: 10, coins: 77, gift: { last: null, next: 0 }, goals: freshGoals(), album: ['lovebird-green', 'lovebird-lutino', 'lovebird-violet'] })
  for (const b of s.cages[0].birds) expect(b.petting).toEqual({ day: 0, times: 0 })
})
test('a damaged game from version 8 is no trouble', () => {
  for (const x of [{ version: 8 }, { version: 8, cages: [null, { birds: [null, 5] }, { birds: 7 }] }]) expect(() => upgradeSave(x)).not.toThrow()
  expect(isState(upgradeSave({ version: 8, cages: [null] }))).toBe(false)
})
test('a new game has its two birds in the album, and three goals', () => {
  const s = newGame('girl')
  expect(s.album).toEqual(['lovebird-green', 'lovebird-lutino'])
  expect(s.goals.now).toEqual([{ id: 'feed5', count: 0 }, { id: 'pet5', count: 0 }, { id: 'clean3', count: 0 }])
  expect(s.goals.later).toHaveLength(12)
  expect(isState(s)).toBe(true)
})
test.each([
  ['no gift', (s: any) => delete s.gift],
  ['a gift that is not one of the seven', (s: any) => (s.gift.next = 7)],
  ['half a gift', (s: any) => (s.gift.next = 1.5)],
  ['a gift day that is not a number', (s: any) => (s.gift.last = 'today')],
  ['no goals', (s: any) => delete s.goals],
  ['an unknown goal', (s: any) => (s.goals.now[0].id = 'fly9')],
  ['a goal twice', (s: any) => (s.goals.later[0] = 'feed5')],
  ['a goal lost', (s: any) => s.goals.later.pop()],
  ['four goals at once', (s: any) => s.goals.now.push({ id: s.goals.later.shift(), count: 0 })],
  ['a goal counted too far', (s: any) => (s.goals.now[0].count = 6)],
  ['no album', (s: any) => delete s.album],
  ['an album of numbers', (s: any) => (s.album = [1])],
  ['a bird without petting', (s: any) => delete s.cages[0].birds[0].petting],
])('%s counts as damaged', (_, change) => {
  const s = structuredClone(newGame('girl'))
  change(s)
  expect(isState(s)).toBe(false)
})

test.each([
  ['two goals only', (s: any) => s.goals.later.push(s.goals.now.pop().id)],
  ['no goals now', (s: any) => (s.goals = { ...s.goals, now: [], later: [...s.goals.now.map((g: any) => g.id), ...s.goals.later] })],
  ['no word on resting goals', (s: any) => delete s.goals.rest],
  ['an unknown goal at rest', (s: any) => (s.goals.rest = { fly9: 2 })],
  ['a rest without an end', (s: any) => (s.goals.rest = { pet5: 'soon' })],
])('%s counts as damaged too', (_, change) => {
  const s = structuredClone(newGame('girl'))
  change(s)
  expect(isState(s)).toBe(false)
})

// --- Version 10: a list of dogs
const nine = (dog: unknown, bowl = 2.5) => {
  const { dogs, pup, ...s } = structuredClone(newGame('girl', 4)) as any
  return { ...s, version: 9, coins: 77, dog, bowl }
}
test('a dog from before is kept, with its food and bones, and gets a name', () => {
  const s = upgradeSave(nine({ food: 63, health: 80 })) as any
  expect(isState(s)).toBe(true)
  expect(s).toMatchObject({ version: 10, coins: 77, bowl: 2.5, pup: 0, nextId: 4 })
  expect(s.dogs).toEqual([{ id: 'dog-3', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 63, kept: false }])
  expect(s.dog).toBeUndefined()
})
test('a dog that was starving lives, and one that finds a bird of its name takes another', () => {
  const old = nine({ food: 0, health: 1 }, 0)
  old.cages[0].birds[0].name = 'Buddy'
  const s = upgradeSave(old) as any
  expect(isState(s)).toBe(true)
  expect(s.dogs[0]).toMatchObject({ name: 'Max', food: 0 })
})
test('a game without a dog has none', () => {
  const s = upgradeSave(nine(null, 0)) as any
  expect(isState(s)).toBe(true)
  expect(s).toMatchObject({ version: 10, dogs: [], pup: 0, nextId: 3 })
})
test('a damaged game from version 9 is no trouble', () => {
  for (const x of [{ version: 9 }, { version: 9, dog: 5, cages: [null] }, { version: 9, dog: {}, cages: [{ birds: [null] }] }]) {
    expect(() => upgradeSave(x)).not.toThrow()
    expect(isState(upgradeSave(x))).toBe(false)
  }
})
