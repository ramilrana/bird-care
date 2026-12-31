import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway } from './away'
import { breedingBlock } from './breeding'
import { CONFIG } from './config'
import { foxArrived, hitFox } from './fox'
import { newGame } from './newGame'
import type { GameState, SimEvent } from './types'

const HOUR = 3_600_000
const care = (s: GameState) => {
  Object.assign(s.cages[0], { feeder: 4, bottle: 4, droppings: 0 })
  for (const b of s.cages[0].birds) Object.assign(b, { happiness: 100, sickDays: null })
}
const live = (s: GameState, days: number, step = 0.02) => {
  const events: (SimEvent & { at: number })[] = []
  for (let i = 0; i < Math.round(days / step); i++) {
    care(s)
    events.push(...advance(s, step).map((e) => ({ ...e, at: s.day })))
  }
  return events
}
/** A game with the fox at the cage. */
const withFox = (seed = 1) => {
  const s = newGame('girl', seed)
  Object.assign(s, { day: 10 })
  s.fox.comesOn = 10
  advance(s, 0.001)
  foxArrived(s)
  expect(s.fox.visit).toMatchObject({ left: CONFIG.fox.stayDays, hits: 0 })
  return s
}
const young = (s: GameState, n: number, grown = true) => {
  for (let i = 0; i < n; i++) s.cages[0].birds.push({ ...s.cages[0].birds[i % 2], id: `bird-${50 + i}`, name: `Y${i}`, original: false, place: 'young', grown, ageDays: grown ? 9 : 0 })
}

test('the fox never comes in the first 8 minutes, then 5 to 12 minutes apart', () => {
  const firsts: number[] = []
  const gaps: number[] = []
  for (let seed = 1; seed <= 200; seed++) {
    const s = newGame('girl', seed)
    firsts.push(s.fox.comesOn)
    s.day = s.fox.comesOn
    advance(s, 0.001)
    foxArrived(s)
    for (let i = 0; i < 3; i++) hitFox(s)
    gaps.push(s.fox.comesOn - s.day)
  }
  expect(Math.min(...firsts)).toBeGreaterThanOrEqual(3.2)
  expect(Math.max(...firsts)).toBeLessThanOrEqual(6)
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2)
  expect(Math.min(...gaps)).toBeLessThan(2.15)
  expect(Math.max(...gaps)).toBeLessThanOrEqual(4.8)
  expect(Math.max(...gaps)).toBeGreaterThan(4.65)
})
test('there is one warning 10 seconds before, and then the fox', () => {
  for (const step of [0.001, 0.02, 0.3]) {
    const s = newGame('girl')
    s.day = 9
    s.fox.comesOn = 10
    const events = live(s, 1.2, step).filter((e) => e.type === 'foxNear' || e.type === 'foxOut')
    expect(events.map((e) => e.type), `${step}`).toEqual(['foxNear', 'foxOut'])
    if (step < 0.01) expect(events[1].at - events[0].at).toBeCloseTo(1 / 15, 2)
  }
})
test('after 2 minutes at the cage it takes one grown bird and goes', () => {
  const s = withFox()
  expect(live(s, 0.78).filter((e) => e.type === 'snatched')).toEqual([])
  const events = live(s, 0.04)
  expect(events.filter((e) => e.type === 'snatched')).toHaveLength(1)
  expect(events.filter((e) => e.type === 'foxLeft')).toEqual([])
  expect(s.cages[0].birds).toHaveLength(1)
  expect(s.fox.visit).toBeNull()
  expect(s.fox.comesOn).toBeGreaterThan(s.day + 1.9)
  expect(s.over).toBe(false)
})
test('any grown bird can be taken, the first two as well, but never a chick', () => {
  const taken = new Set<string>()
  for (let seed = 1; seed <= 80; seed++) {
    const s = withFox(seed)
    young(s, 2)
    young(s, 1, false)
    s.cages[0].birds[4].id = 'bird-77'
    for (const e of advance(s, 0.81)) if (e.type === 'snatched') taken.add(e.birdId)
    expect(s.cages[0].birds.some((b) => b.id === 'bird-77')).toBe(true)
  }
  expect([...taken].sort()).toEqual(['bird-1', 'bird-2', 'bird-50', 'bird-51'])
})
test('the last grown bird is always safe, even with chicks', () => {
  for (const chicks of [0, 2]) {
    const s = withFox()
    s.cages[0].birds.pop()
    young(s, chicks, false)
    const events = live(s, 0.82)
    expect(events.filter((e) => e.type === 'snatched')).toEqual([])
    expect(events.filter((e) => e.type === 'foxLeft')).toMatchObject([{ why: 'nothing' }])
    expect(s.cages[0].birds).toHaveLength(1 + chicks)
  }
})
test('eggs still hatch when the fox takes their mother', () => {
  const s = withFox()
  const [c] = s.cages
  c.eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i + 80}`, sex, look: 'lovebird-green', progress: 0.05 }))
  // Only the mother can be chosen beside another male.
  c.birds.find((b) => b.sex === 'female')!.id = 'bird-2'
  for (let seed = 1; seed < 60 && c.birds.length === 2; seed++) {
    const copy = structuredClone(s)
    copy.seed = seed
    advance(copy, 0.81)
    if (copy.cages[0].birds.some((b) => b.id === 'bird-2')) continue
    expect(breedingBlock(copy.cages[0])).toBe('needsPair')
    expect(live(copy, 1).some((e) => e.type === 'hatched')).toBe(true)
    return
  }
  throw new Error('The mother was never taken.')
})
test('three hits drive it off, and more change nothing', () => {
  const s = withFox()
  expect([hitFox(s), hitFox(s)].map((r) => [r.ok, r.gone])).toEqual([[true, false], [true, false]])
  expect(hitFox(s)).toMatchObject({ ok: true, gone: true })
  const after = structuredClone(s)
  expect(hitFox(s)).toMatchObject({ ok: false, gone: false })
  expect(s).toEqual(after)
  expect(live(s, 1).some((e) => e.type === 'snatched')).toBe(false)
})
test('it can be hit on its way, before it reaches the cage', () => {
  const s = newGame('girl')
  Object.assign(s, { day: 10 })
  s.fox.comesOn = 10
  advance(s, 0.001)
  expect(s.fox.visit!.left).toBeNull()
  expect(hitFox(s).ok).toBe(true)
})
test('a fox nobody draws still counts as arrived, so time cannot be stopped', () => {
  const s = newGame('girl')
  Object.assign(s, { day: 10 })
  s.fox.comesOn = 10
  live(s, 0.3)
  expect(s.fox.visit!.left).toBeLessThan(0.8)
})
test.each([1000, HOUR, 30 * 24 * HOUR])('going away for %i ms scares the fox off, and it is back 2 minutes after the return', (ms) => {
  const s = withFox()
  live(s, 0.78)
  applyAway(s, ms)
  expect(s.cages[0].birds).toHaveLength(2)
  expect(s.fox.visit).toBeNull()
  expect(s.fox.comesOn).toBeCloseTo(s.day + 0.8)
})
test('no absence brings the fox sooner than 2 minutes after the return', () => {
  const s = newGame('girl')
  applyAway(s, 30 * 24 * HOUR)
  expect(s.day).toBeGreaterThan(6)
  expect(s.fox.comesOn).toBeCloseTo(s.day + 0.8)
  const early = newGame('girl')
  const due = early.fox.comesOn
  applyAway(early, HOUR)
  expect(early.fox.comesOn).toBe(due)
})
test('one long step and many short ones tell the same story', () => {
  const story = (parts: number) => {
    const s = newGame('girl', 6)
    s.day = 10
    s.fox.comesOn = 10.5
    Object.assign(s.cages[0], { feeder: 60, bottle: 60 })
    const events: SimEvent[] = []
    for (let i = 0; i < parts; i++) events.push(...advance(s, 3 / parts))
    return [events.map((e) => e.type + ('name' in e ? e.name : '')), s.seed]
  }
  expect(story(1)[0]).toContain('foxOut')
  expect(story(1500)).toEqual(story(1))
})

// --- Several cages
/** Three cages with grown birds in the first and third, and only a chick in the second. */
const garden = (seed: number) => {
  const s = newGame('girl', seed)
  const [first] = s.cages
  const bird = (id: string, grown = true) => ({ ...first.birds[0], id, name: id, original: false, grown, ageDays: grown ? 9 : 0 })
  const cage = (n: number, birds: GameState['cages'][0]['birds']) => ({ ...structuredClone(first), id: `cage-${n}`, birds })
  s.cages.push(cage(2, [bird('bird-60', false)]), cage(3, [bird('bird-61'), bird('bird-62')]), cage(4, []))
  Object.assign(s, { day: 10 })
  s.fox.comesOn = 10
  advance(s, 0.001)
  foxArrived(s)
  return s
}
test('it goes to any cage with grown birds, and takes one from there', () => {
  const visited = new Set<string>()
  for (let seed = 1; seed <= 40; seed++) {
    const s = garden(seed)
    const at = s.fox.visit!.cageId
    visited.add(at)
    const before = s.cages.map((c) => c.birds.filter((b) => b.grown).length)
    expect(advance(s, 0.81).filter((e) => e.type === 'snatched')).toHaveLength(1)
    const lost = s.cages.filter((c, i) => c.birds.filter((b) => b.grown).length < before[i])
    expect(lost.map((c) => c.id)).toEqual([at])
  }
  expect([...visited].sort()).toEqual(['cage-1', 'cage-3'])
})
test('it leaves with nothing when its cage was emptied, though others have birds', () => {
  const s = garden(1)
  const at = s.cages.find((c) => c.id === s.fox.visit!.cageId)!
  at.birds = []
  expect(advance(s, 0.81).filter((e) => e.type === 'snatched' || e.type === 'foxLeft')).toEqual([{ type: 'foxLeft', why: 'nothing' }])
})
test('the last grown bird of the whole garden is safe, and one of two is not', () => {
  const s = garden(1)
  for (const c of s.cages) c.birds = c.id === s.fox.visit!.cageId ? c.birds.slice(0, 1) : c.birds.filter((b) => !b.grown)
  const t = structuredClone(s)
  expect(advance(s, 0.81).some((e) => e.type === 'snatched')).toBe(false)
  const other = t.cages.find((c) => c.id !== t.fox.visit!.cageId)!
  other.birds.push({ ...t.cages[0].birds[0], ...newGame('girl').cages[0].birds[0], id: 'bird-70' })
  expect(advance(t, 0.81).some((e) => e.type === 'snatched')).toBe(true)
})
