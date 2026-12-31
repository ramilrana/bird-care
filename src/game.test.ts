import { beforeEach, expect, test, vi } from 'vitest'
import { createGame, type GameDeps } from './game'
import type { SaveResult, SaveStore } from './save/save'
import { buy } from './sim/actions'
import type { GameState } from './sim/types'

const MIN = 60_000
const HOUR = 60 * MIN
let clock = 1_000_000
let saved: { state: GameState; savedAt: number } | null
let saves: number
let result: SaveResult
const spies = () => ({ onEvents: vi.fn<GameDeps['onEvents']>(), onAway: vi.fn<GameDeps['onAway']>(), onGlance: vi.fn<GameDeps['onGlance']>(), onNotice: vi.fn<GameDeps['onNotice']>(), onLostTurn: vi.fn<GameDeps['onLostTurn']>(), onIdle: vi.fn<GameDeps['onIdle']>() })
let deps: GameDeps & ReturnType<typeof spies>
let from: 'main' | 'backup'
let unreadable: boolean

beforeEach(() => {
  saved = null
  saves = 0
  result = 'saved'
  from = 'main'
  unreadable = false
  const store: SaveStore = {
    save(state, savedAt) {
      saves++
      if (result === 'saved') saved = structuredClone({ state, savedAt })
      return result
    },
    load: () => saved && { ...structuredClone(saved), from },
    unreadable: () => unreadable,
    clear: () => void (saved = null),
  }
  deps = { store, now: () => clock, ...spies() }
})
const run = (g: ReturnType<typeof createGame>, ms: number, step = 100, playing = true) => {
  for (let t = 0; t < ms; t += step) {
    clock += step
    if (playing) g.touched()
    g.frame()
  }
}
const begin = () => {
  const g = createGame(deps)
  g.start('girl')
  g.frame()
  return g
}

test('two and a half minutes of play is one game day', () => {
  const g = begin()
  run(g, 2.5 * MIN)
  expect(g.state!.day).toBeCloseTo(1, 2)
})
test('the game saves every ten seconds, after an action, and when hidden', () => {
  const g = begin()
  saves = 0
  run(g, 30_500)
  expect(saves).toBe(3)
  expect(g.act((s) => buy(s, 'water')).ok).toBe(true)
  expect(saves).toBe(4)
  expect(saved!.state.coins).toBe(495)
  g.hide()
  expect(saves).toBe(5)
})
test('an hour and a quarter hidden is one slow day', () => {
  const g = begin()
  g.hide()
  clock += 1.25 * HOUR
  g.reveal()
  expect(g.state!.day).toBeCloseTo(1, 2)
  expect(deps.onAway).toHaveBeenCalledTimes(1)
  expect(g.state!.graceDays).toBeGreaterThan(0)
})
test('a laptop that slept counts as time away, not play', () => {
  const g = begin()
  clock += 2.5 * HOUR
  g.frame()
  expect(g.state!.day).toBeCloseTo(2, 2)
  expect(g.state!.over).toBe(false)
})
test('time away is applied once when the game is opened again', () => {
  begin().hide()
  clock += 1.25 * HOUR
  createGame(deps)
  const again = createGame(deps)
  expect(again.state!.day).toBeCloseTo(1, 2)
})
test('a short absence shows no summary', () => {
  const g = begin()
  g.hide()
  clock += 4 * MIN
  g.reveal()
  expect(deps.onAway).not.toHaveBeenCalled()
})
test('a tab that lost its turn neither plays nor saves', () => {
  const g = begin()
  g.pauseForOtherTab()
  saves = 0
  const { day } = g.state!
  run(g, MIN)
  g.hide()
  clock += HOUR
  g.reveal()
  expect(g.act((s) => buy(s, 'food')).ok).toBe(false)
  expect(g.state!.day).toBe(day)
  expect(saves).toBe(0)
})
test('loading the backup tells the player once', () => {
  begin().hide()
  from = 'backup'
  createGame(deps)
  expect(deps.onNotice).toHaveBeenCalledTimes(1)
})
test('a browser that will not save is mentioned once', () => {
  result = 'failed'
  const g = begin()
  run(g, 60_000)
  expect(deps.onNotice).toHaveBeenCalledTimes(1)
})
test('losing the last bird is announced, saved, and stops time', () => {
  const g = begin()
  for (const b of g.state!.cages[0].birds) Object.assign(b, { health: 0.01, hunger: 0, thirst: 0 })
  Object.assign(g.state!.cages[0], { feeder: 0, bottle: 0 })
  run(g, 2000)
  expect(deps.onEvents.mock.calls.flat(2).map((e) => e.type)).toContain('gameOver')
  expect(saved!.state.over).toBe(true)
  const { day } = g.state!
  run(g, 5000)
  expect(g.state!.day).toBe(day)
})
test('starting over clears the save, and hiding does not bring it back', () => {
  const g = begin()
  g.restart()
  expect(g.state).toBeNull()
  g.hide()
  expect(saved).toBeNull()
})
test('a tab that wakes up to find newer progress stops at once', () => {
  const g = begin()
  g.hide()
  clock += 5 * HOUR
  result = 'taken'
  g.reveal()
  expect(deps.onLostTurn).toHaveBeenCalledTimes(1)
  expect(deps.onAway).not.toHaveBeenCalled()
  saves = 0
  run(g, MIN)
  expect(saves).toBe(0)
  expect(g.act((s) => buy(s, 'food')).ok).toBe(false)
})
test('after three untouched minutes the birds live in slow time', () => {
  const g = begin()
  run(g, 63 * MIN, 1000, false)
  expect(deps.onIdle).toHaveBeenCalledTimes(1)
  expect(deps.onIdle).toHaveBeenLastCalledWith(true)
  g.touched()
  expect(deps.onIdle).toHaveBeenLastCalledWith(false)
  // Three minutes of play, then an hour of slow time, an hour and a quarter to a day.
  expect(g.state!.day).toBeCloseTo(3 / 2.5 + 1 / 1.25, 1)
  expect(deps.onAway).toHaveBeenCalledTimes(1)
  for (const b of g.state!.cages[0].birds) expect(b.health).toBe(100)
})
test('a night left open on screen kills nobody', () => {
  const g = begin()
  run(g, 9 * HOUR, 4000, false)
  g.touched()
  expect(g.state!.over).toBe(false)
  expect(g.state!.cages[0].birds).toHaveLength(2)
})
test('touching the game keeps it at full speed', () => {
  const g = begin()
  run(g, 10 * MIN)
  expect(deps.onIdle).not.toHaveBeenCalled()
  expect(g.state!.day).toBeCloseTo(4, 1)
})
test('closing the game while idle still counts all the time away, once', () => {
  const g = begin()
  run(g, 3 * MIN + 2000, 1000, false)
  clock += 1.25 * HOUR
  g.hide()
  clock += 1.25 * HOUR
  expect(createGame(deps).state!.day).toBeCloseTo(1.2 + 2, 1)
})
test('an unreadable save is explained', () => {
  unreadable = true
  createGame(deps)
  expect(deps.onNotice).toHaveBeenCalledWith('Your saved game was damaged and could not be opened, so you will need to start again.')
})
const eggsIn = (g: ReturnType<typeof createGame>, progress: number) =>
  (g.state!.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: i ? 'lovebird-violet' : 'lovebird-green', progress })))
test('laying, hatching and growing up are announced and saved at once', () => {
  const g = begin()
  const types = () => deps.onEvents.mock.calls.flat(2).map((e) => e.type)
  const [c] = g.state!.cages
  const soon = (type: string, prepare: () => void) => {
    prepare()
    saves = 0
    for (let i = 0; i < 20 && !types().includes(type as never); i++) run(g, 100)
    expect(types()).toContain(type)
    expect(saves).toBe(1)
  }
  soon('laid', () => (c.laying = 0.999))
  soon('hatched', () => c.eggs.forEach((e) => (e.progress = 0.999)))
  soon('grown', () => c.birds.slice(2).forEach((b) => (b.ageDays = 1.999)))
})
test('loading again just before hatching gives the same chicks', () => {
  const g = begin()
  eggsIn(g, 0.993)
  g.act((s) => buy(s, 'water'))
  const story = () => {
    const again = createGame(deps)
    run(again, 4000)
    return again.state!.cages[0].birds.slice(2).map((b) => [b.name, b.sex, b.look])
  }
  const before = structuredClone(saved)
  const first = story()
  expect(first).toHaveLength(2)
  saved = before
  expect(story()).toEqual(first)
})
test('time stands still while the player reads, but not while the game is closed', () => {
  const g = begin()
  run(g, 1000)
  const { day } = g.state!
  g.setWaiting(true)
  run(g, 10 * MIN, 1000, false)
  expect(g.state!.day).toBe(day)
  expect(deps.onIdle).not.toHaveBeenCalled()
  g.setWaiting(false)
  run(g, 1000)
  expect(g.state!.day - day).toBeCloseTo(1000 / 150_000, 3)
  g.setWaiting(true)
  g.hide()
  clock += 1.25 * HOUR
  g.reveal()
  expect(g.state!.day - day).toBeCloseTo(1, 1)
})
test('a loaded game that cannot be stored leaves the old one in place', () => {
  const g = begin()
  const old = g.state
  result = 'failed'
  expect(g.replace({ ...structuredClone(g.state!), coins: 9 })).toBe(false)
  expect(g.state).toBe(old)
  result = 'saved'
  expect(g.replace({ ...structuredClone(g.state!), coins: 9 })).toBe(true)
  expect(saved!.state.coins).toBe(9)
})
test('falling sick is saved at once, so closing the game cannot undo it', () => {
  const g = begin()
  const sick = (s: GameState) => s.cages[0].birds.some((b) => b.sickDays !== null)
  g.state!.day = 3
  for (let i = 0; i < 30_000 && !sick(g.state!); i++) {
    Object.assign(g.state!.cages[0], { droppings: 10, feeder: 4, bottle: 4 })
    run(g, 100)
  }
  expect(sick(g.state!)).toBe(true)
  expect(sick(saved!.state)).toBe(true)
})
test('a phone put down as the fox arrives does not lose a bird', () => {
  const g = begin()
  const s = g.state!
  s.day = 10
  s.fox.comesOn = 10
  run(g, 6000)
  s.fox.visit!.left = 0.8
  g.touched()
  run(g, 4 * MIN, 100, false)
  expect(deps.onIdle).toHaveBeenLastCalledWith(true)
  expect(g.state!.cages[0].birds).toHaveLength(2)
  g.touched()
  expect(g.state!.fox.visit).toBeNull()
  expect(g.state!.cages[0].birds).toHaveLength(2)
})
test('what hatched in a short absence is told, without a summary', () => {
  const g = begin()
  g.state!.cages[0].eggs = [{ id: 'egg-9', sex: 'male', look: 'lovebird-green', progress: 0.97 }]
  g.hide()
  clock += 4 * MIN
  g.reveal()
  expect(deps.onAway).not.toHaveBeenCalled()
  expect(deps.onGlance).toHaveBeenCalledTimes(1)
  expect(deps.onGlance.mock.calls[0][0]).toMatchObject({ hatchedIn: ['cage-1'] })
  g.hide()
  clock += 1000
  g.reveal()
  expect(deps.onGlance).toHaveBeenCalledTimes(1)
})

test('a new sticker found in a short absence is told', () => {
  const g = begin()
  const [pip] = g.state!.cages[0].birds
  g.state!.cages[0].birds.push({ ...pip, id: 'bird-3', name: 'Violet', look: 'lovebird-violet', original: false })
  g.hide()
  g.state!.album = ['lovebird-green', 'lovebird-lutino']
  clock += 20_000
  g.reveal()
  expect(deps.onGlance).toHaveBeenCalledTimes(1)
  expect(deps.onGlance.mock.calls[0][0].stickers).toMatchObject([{ look: 'lovebird-violet' }])
})
