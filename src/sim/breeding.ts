import { breedOfLook, childLook, newName } from './breeds'
import { CONFIG } from './config'
import { did } from './goals'
import { isSick } from './health'
import { layingShare } from './items'
import { chance } from './random'
import { cleanliness, type Bird, type Cage, type Egg, type GameState, type SimEvent } from './types'

/** Steps of time add up with tiny errors, so "done" is a hair under 1. */
export const DONE = 1 - 1e-6
export const isReady = (e: Egg) => e.progress >= DONE
export type BreedingBlock = 'needsPair' | 'eggsFirst' | 'cageFull' | 'sick' | 'unhappy' | null

const values = (b: Bird, c: Cage) => [b.hunger, b.thirst, b.happiness, b.health, cleanliness(c)]
export const wellbeing = (b: Bird, c: Cage) => values(b, c).reduce((a, v) => a + v, 0) / 5
/** The grown male and female in the parent places, if there are both. */
export function pairOf(c: Cage): { mother: Bird; father: Bird } | null {
  const parents = c.birds.filter((b) => b.place === 'parent' && b.grown)
  const mother = parents.find((b) => b.sex === 'female')
  const father = parents.find((b) => b.sex === 'male')
  return mother && father ? { mother, father } : null
}

export const CLUTCH = 2
/** Places left in a cage. Each egg already has one. */
export const room = (c: Cage) => CONFIG.cage.maxBirds - c.birds.length - c.eggs.length

/** Why the pair is not getting ready to lay, or null when it is. */
export function breedingBlock(c: Cage): BreedingBlock {
  const { minWellbeing, minValue } = CONFIG.breeding
  const pair = pairOf(c)
  if (!pair) return 'needsPair'
  if (c.eggs.length) return 'eggsFirst'
  if (room(c) < CLUTCH) return 'cageFull'
  if (isSick(pair.mother) || isSick(pair.father)) return 'sick'
  const well = (b: Bird) => wellbeing(b, c) >= minWellbeing && Math.min(...values(b, c)) >= minValue
  return well(pair.mother) && well(pair.father) ? null : 'unhappy'
}

const layingTime = (c: Cage) => {
  const { layDays, happyAt, happyTime, fastestLayDays } = CONFIG.breeding
  const pair = pairOf(c)
  const happy = pair && Math.min(pair.mother.happiness, pair.father.happiness) >= happyAt
  return Math.max(fastestLayDays, layDays * layingShare(c) * (happy ? happyTime : 1))
}
export const layingDaysLeft = (c: Cage) => (1 - c.laying) * layingTime(c)

export function newBird(s: GameState, b: Pick<Bird, 'sex' | 'look' | 'place' | 'grown' | 'gifted' | 'ageDays'>): Bird {
  return { id: `bird-${s.nextId++}`, name: newName(s), breed: breedOfLook(b.look), original: false, kept: false, petting: { day: 0, times: 0 }, hunger: 100, thirst: 100, happiness: 100, health: 100, sickDays: null, droppingProgress: 0, ...b }
}

/** Laying, hatching and growing for one cage. Eggs are laid only while someone is playing, so one absence brings one brood at most. */
export function stepBreeding(s: GameState, c: Cage, dt: number, playing: boolean): SimEvent[] {
  const events: SimEvent[] = []
  // Eggs left alone, by death or the fox, still hatch: they were warm long enough.
  if (!c.birds.length && !c.eggs.length) return events

  for (const b of c.birds) {
    if (b.grown || b.ageDays < CONFIG.breeding.growDays * DONE) continue
    b.grown = true
    s.birdsRaised++
    did(s, 'raise')
    if (!s.raised.includes(b.breed)) {
      s.raised.push(b.breed)
      did(s, 'species')
    }
    events.push({ type: 'grown', birdId: b.id, name: b.name, look: b.look })
  }

  for (const e of c.eggs) e.progress = Math.min(1, e.progress + dt / CONFIG.breeding.hatchDays)
  const ready = c.eggs.filter(isReady)
  if (ready.length) {
    c.eggs = c.eggs.filter((e) => !ready.includes(e))
    const names = ready.map((e) => {
      const chick = newBird(s, { sex: e.sex, look: e.look, place: 'young', grown: false, gifted: false, ageDays: 0 })
      c.birds.push(chick)
      return chick.name
    })
    events.push({ type: 'hatched', cageId: c.id, names })
  }

  const block = breedingBlock(c)
  // A pair that is only unwell or unhappy carries on where it was.
  if (block && block !== 'unhappy' && block !== 'sick') c.laying = 0
  if (block || !playing) return events
  c.laying += dt / layingTime(c)
  if (c.laying < DONE) return events
  c.laying = 0
  const { mother, father } = pairOf(c)!
  const sexes = chance(s) < 0.5 ? (['male', 'female'] as const) : (['female', 'male'] as const)
  c.eggs = sexes.map((sex) => ({ id: `egg-${s.nextId++}`, sex, look: childLook(s, mother.look, father.look), progress: 0 }))
  events.push({ type: 'laid', cageId: c.id })
  return events
}
