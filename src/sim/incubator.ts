import type { ActionResult } from './actions'
import { BREEDS, commonLook, type HomeKind } from './breeds'
import { DONE, newBird } from './breeding'
import { homeKind, homeName } from './cages'
import { CONFIG } from './config'
import { BREED_IDS, type Breed, type Egg, type GameState, type SimEvent } from './types'
import { aOrAn, capital, missing } from './words'

const no = (message: string): ActionResult => ({ ok: false, message })
const OVER = 'The game is over.'

/** The species that has to grow up here before this one is sold, or null. */
const before = (breed: Breed): Breed | null => {
  const i = BREED_IDS.indexOf(breed)
  return i > 1 ? BREED_IDS[i - 1] : null
}
export function unlocked(s: GameState, breed: Breed): boolean {
  const first = before(breed)
  return !first || s.raised.includes(first)
}

export function buyIncubator(s: GameState): ActionResult {
  const { incubator } = CONFIG.prices
  const reason = s.over ? OVER : s.incubator ? 'You already have an incubator.' : missing(s.coins, incubator)
  if (reason) return no(reason)
  s.coins -= incubator
  s.incubator = { eggs: null }
  return { ok: true, message: 'Your incubator is ready. Buy a pair of eggs to put in it.' }
}

export const emptyCage = (s: GameState, kind: HomeKind) => s.cages.find((c) => homeKind(c.id) === kind && !c.birds.length && !c.eggs.length)
/** What a pair of eggs costs, and why it cannot be bought now, or an empty reason. */
export function eggOffer(s: GameState, breed: Breed): { coins: number; reason: string } {
  const coins = CONFIG.breeds[breed].eggs
  if (coins === null) return { coins: 0, reason: `${BREEDS[breed].name} eggs are not sold here.` }
  const reason = s.over
    ? OVER
    : !unlocked(s, breed)
      ? `Raise ${aOrAn(BREEDS[before(breed)!].one)} first.`
      : !s.incubator
        ? 'You need an incubator first.'
        : s.incubator.eggs
          ? 'The incubator is in use.'
          : !emptyCage(s, BREEDS[breed].home)
            ? `You need an empty ${BREEDS[breed].home} for the chicks.`
            : missing(s.coins, coins)
  return { coins, reason }
}
export function buyEggs(s: GameState, breed: Breed): ActionResult {
  const { coins, reason } = eggOffer(s, breed)
  if (reason) return no(reason)
  const { id } = emptyCage(s, BREEDS[breed].home)!
  const egg = (sex: Egg['sex']): Egg => ({ id: `egg-${s.nextId++}`, sex, look: commonLook(s, breed), progress: 0 })
  s.coins -= coins
  s.incubator!.eggs = { breed, cageId: id, progress: 0, pair: [egg('male'), egg('female')] }
  return { ok: true, message: `Two ${BREEDS[breed].one} eggs are warm in the incubator. ${capital(homeName(id))} waits for them.` }
}

export const clutchReady = (s: GameState) => (s.incubator?.eggs?.progress ?? 0) >= DONE
/** Warms the eggs until they hatch. */
export function stepIncubator(s: GameState, dt: number): SimEvent[] {
  const clutch = s.incubator?.eggs
  if (!clutch) return []
  clutch.progress = Math.min(1, clutch.progress + dt / CONFIG.breeding.hatchDays)
  const cage = s.cages.find((c) => c.id === clutch.cageId)
  if (!cage || !clutchReady(s)) return []
  s.incubator!.eggs = null
  const names = clutch.pair.map((e) => {
    const chick = newBird(s, { sex: e.sex, look: e.look, place: 'parent', grown: false, gifted: false, ageDays: 0 })
    cage.birds.push(chick)
    return chick.name
  })
  return [{ type: 'hatched', cageId: cage.id, names }]
}
