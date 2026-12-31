import { expect, test } from 'vitest'
import { newGame } from '../sim/newGame'
import type { Cage } from '../sim/types'
import { GREY, LINES, type Occasion } from './lines'
import { createTalk, say, type Around } from './talk'

const OCCASIONS = Object.keys(LINES) as Occasion[]
/** Which lines a text could be, by occasion. */
const from = (text: string, name = 'Ana'): Occasion[] => OCCASIONS.filter((o) => [...LINES[o], ...(GREY[o] ?? [])].some((l) => say(l, name) === text))

const setUp = (change: (c: Cage) => void = () => {}) => {
  const [cage] = newGame('girl').cages
  change(cage)
  let n = 0
  // Goes round, so that every line gets its turn.
  const talk = createTalk(() => (n = (n + 0.37) % 1))
  const around: Around = { cage, distance: 2, name: 'Ana', hour: 9, seen: cage.birds.map((b) => b.id), quiet: false }
  /** Everything said in so many seconds. */
  const listen = (seconds: number, more: Partial<Around> = {}) => {
    const said: { at: number; birdId: string; text: string; call: string | null }[] = []
    for (let t = 0; t < seconds; t += 0.1) {
      const line = talk.update(0.1, { ...around, ...more })
      if (line) said.push({ at: t, ...line })
    }
    return said
  }
  return { cage, talk, listen }
}

test('a bird greets a child who comes near, by name and with its own call', () => {
  const { listen } = setUp()
  expect(listen(5, { distance: 3.1 })).toEqual([])
  const [line, ...more] = listen(5, { distance: 3 })
  expect(line.at).toBeLessThan(0.2)
  expect(line.call).toBe('lovebird')
  expect(from(line.text).some((o) => o === 'hello' || o === 'morning')).toBe(true)
  expect(more).toEqual([])
})
test('it greets again only after a minute away', () => {
  const { listen } = setUp()
  listen(1)
  listen(50, { distance: 6 })
  // It may chat, but that is no greeting.
  expect(listen(1).every((l) => from(l.text).includes('chatter'))).toBe(true)
  listen(61, { distance: 6 })
  expect(listen(1)[0].call).toBe('lovebird')
})
test.each([[0, 'evening'], [4, 'evening'], [5, 'morning'], [8, 'morning'], [12, 'afternoon'], [17, 'afternoon'], [18, 'evening'], [23, 'evening']] as const)('at %i it can be %s', (hour, when) => {
  const heard = new Set<Occasion>()
  const { listen } = setUp()
  for (let i = 0; i < 30; i++) {
    for (const l of listen(1, { hour })) for (const o of from(l.text)) heard.add(o)
    listen(61, { hour, distance: 9 })
  }
  expect([...heard].filter((o) => ['morning', 'afternoon', 'evening'].includes(o))).toEqual([when])
  expect(heard.has('hello')).toBe(true)
})
test('after an absence the welcome comes first, even from hungry birds, and then what they need', () => {
  const { talk, listen } = setUp((c) => c.birds.forEach((b) => (b.hunger = 20)))
  talk.cameBack()
  const said = listen(12)
  expect(from(said[0].text)).toContain('back')
  expect(from(said[1].text)).toContain('hungry')
  expect(said[1].at).toBeGreaterThan(4)
})
test.each([
  ['sick', (c: Cage): void => void (c.birds[1].sickDays = 0)],
  ['hungry', (c: Cage): void => void (c.birds[1].hunger = 39)],
  ['thirsty', (c: Cage): void => void (c.birds[1].thirst = 39)],
  ['sad', (c: Cage): void => void (c.birds[1].happiness = 39)],
] as const)('a %s bird says so instead of a greeting', (occasion, change) => {
  const [line] = setUp(change).listen(1)
  expect(from(line.text)).toContain(occasion)
  expect(line.birdId).toBe('bird-2')
})
test('they thank at once, and chat no sooner than 20 seconds after the last line', () => {
  const { talk, listen } = setUp()
  listen(1)
  talk.thank('cage-1', 'feed')
  const [thanks] = listen(0.2)
  expect(from(thanks.text)).toContain('feed')
  const chat = listen(60)
  expect(chat[0].at).toBeGreaterThan(19.5)
  expect(from(chat[0].text)).toContain('chatter')
  for (let i = 1; i < chat.length; i++) expect(chat[i].at - chat[i - 1].at).toBeGreaterThanOrEqual(19.9)
})
test('only a grown bird that can be seen speaks, and nobody thanks for another home', () => {
  const { talk, listen, cage } = setUp()
  expect(listen(3, { seen: [] })).toEqual([])
  expect(listen(1, { seen: ['bird-2'] })[0].birdId).toBe('bird-2')
  talk.thank('cage-2', 'feed')
  expect(listen(1)).toEqual([])
  for (const b of cage.birds) b.grown = false
  expect(listen(100)).toEqual([])
})
test('nothing is said while it is quiet, or with nobody there', () => {
  const { talk, listen } = setUp()
  talk.thank('cage-1', 'feed')
  expect(listen(100, { quiet: true })).toEqual([])
  expect(listen(30, { cage: null })).toEqual([])
  // The greeting was not used up.
  expect(from(listen(1)[0].text).some((o) => o === 'hello' || o === 'morning')).toBe(true)
})
test('the same line never comes twice in a row', () => {
  const said = setUp().listen(3000).map((l) => l.text)
  expect(said.length).toBeGreaterThan(50)
  for (let i = 1; i < said.length; i++) expect(said[i]).not.toBe(said[i - 1])
})
test('a grey says things of its own', () => {
  const { listen } = setUp((c) => c.birds.forEach((b) => Object.assign(b, { breed: 'africanGrey', look: 'african-grey' })))
  const own = Object.values(GREY).flat().map((l) => say(l, 'Ana'))
  expect(listen(3000).some((l) => own.includes(l.text))).toBe(true)
})

test('there are lines enough, and all are short', () => {
  for (const o of OCCASIONS) {
    expect(new Set(LINES[o]).size, o).toBeGreaterThanOrEqual(6)
    for (const l of [...LINES[o], ...(GREY[o] ?? [])]) expect(say(l, 'Maximilianus').length, l).toBeLessThanOrEqual(40)
  }
})
test('without a name every line still reads well', () => {
  for (const l of [...Object.values(LINES), ...Object.values(GREY)].flat()) {
    const text = say(l, '')
    expect(text, l).toMatch(/^[A-Z].*[.!?]$/)
    expect(text, l).not.toMatch(/\{|\}|undefined| [,.!?]|  |,[.!?]/)
  }
  expect(say('Hello, {name}!', '')).toBe('Hello!')
  expect(say('{name}! You came back!', '')).toBe('You came back!')
})
test('a child who read beside the cage has not been away', () => {
  const { listen } = setUp()
  listen(1)
  listen(120, { quiet: true })
  expect(listen(1).every((l) => l.call === null)).toBe(true)
  listen(120, { quiet: true, distance: 9 })
  expect(listen(1)[0].call).toBe('lovebird')
})

test('a petted bird says something itself, now and then, and never over another bubble', () => {
  const { talk, listen, cage } = setUp()
  listen(6)
  const said: string[] = []
  for (let i = 0; i < 60; i++) {
    talk.petted(cage.birds[1].id)
    said.push(...listen(0.3).filter((x) => x.birdId === cage.birds[1].id && from(x.text).includes('pet')).map((x) => x.text))
    listen(4)
  }
  expect(said.length).toBeGreaterThan(8)
  expect(said.length).toBeLessThan(35)
  let last = -9
  let at = 0
  for (let i = 0; i < 200; i++, at += 0.1) {
    talk.petted(cage.birds[1].id)
    if (!talkOnce(talk, cage)) continue
    expect(at - last).toBeGreaterThan(3.9)
    last = at
  }
  expect(last).toBeGreaterThan(0)
})
const talkOnce = (talk: ReturnType<typeof createTalk>, cage: Cage) => talk.update(0.1, { cage, distance: 0, name: 'Ana', hour: 9, seen: cage.birds.map((b) => b.id), quiet: false })
test('a petted bird that cannot be seen says nothing', () => {
  const { talk, listen, cage } = setUp()
  listen(6)
  for (let i = 0; i < 12; i++) {
    talk.petted(cage.birds[1].id)
    expect(listen(0.3, { seen: ['bird-1'] })).toEqual([])
  }
})
