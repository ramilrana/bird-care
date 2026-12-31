import type { ActionResult } from './actions'
import { CONFIG } from './config'
import { dogGuards } from './dog'
import { did } from './goals'
import { chance, pick } from './random'
import type { GameState, SimEvent } from './types'

const DONE = 1e-9
/** The day of a visit that follows `from`, between the shortest and the longest wait. */
const later = (from: number, luck: number) => {
  const [least, most] = CONFIG.fox.everyDays
  return from + least + luck * (most - least)
}
/** The first visit of a new game. Its luck is only borrowed, so colors and names stay as the seed gives them. */
export const firstVisit = (seed: number) => CONFIG.fox.firstDays + later(0, chance({ seed } as GameState)) - CONFIG.fox.everyDays[0]

function leave(s: GameState) {
  s.fox = { comesOn: later(s.day, chance(s)), visit: null }
}
const grownBirds = (s: GameState) => s.cages.flatMap((c) => c.birds.filter((b) => b.grown))

/** The fox's comings and goings while someone is playing. `before` is the day this step began on. */
export function stepFox(s: GameState, before: number): SimEvent[] {
  const { warnDays, walkDays, stayDays, dogDays } = CONFIG.fox
  const { visit, comesOn } = s.fox
  const events: SimEvent[] = []
  if (!visit) {
    const warn = comesOn - warnDays
    if (before < warn && s.day >= warn) events.push({ type: 'foxNear' })
    if (s.day < comesOn) return events
    // With one cage there is nothing to choose, and chance is not asked.
    const homes = s.cages.filter((c) => c.birds.some((b) => b.grown))
    const { id: cageId } = homes.length > 1 ? pick(s, homes) : (homes[0] ?? s.cages[0])
    s.fox.visit = { cageId, left: null, hits: 0, guarded: 0, out: 0 }
    return [...events, { type: 'foxOut' }]
  }
  const dt = s.day - before
  visit.out += dt
  if (visit.left === null) {
    // The garden says when it is there; if nobody draws the garden, it gets there anyway.
    if (visit.out >= walkDays) visit.left = stayDays
    return events
  }
  visit.left -= dt
  if (dogGuards(s) && (visit.guarded += dt) >= dogDays - DONE) {
    leave(s)
    did(s, 'fox')
    return [{ type: 'foxLeft', why: 'dog' }]
  }
  if (visit.left > DONE) return events
  const cage = s.cages.find((c) => c.id === visit.cageId)
  const birds = cage?.birds.filter((b) => b.grown) ?? []
  // The last grown bird in the whole garden is always safe.
  if (!cage || !birds.length || grownBirds(s).length < 2) {
    leave(s)
    did(s, 'fox')
    return [{ type: 'foxLeft', why: 'nothing' }]
  }
  const taken = pick(s, birds)
  cage.birds = cage.birds.filter((b) => b !== taken)
  leave(s)
  return [{ type: 'snatched', birdId: taken.id, name: taken.name }]
}

/** The fox has reached the cage, so its 2 minutes begin. */
export function foxArrived(s: GameState): ActionResult {
  const { visit } = s.fox
  if (s.over || !visit || visit.left !== null) return { ok: false, message: '' }
  visit.left = CONFIG.fox.stayDays
  return { ok: true, message: '' }
}
/** A seed ball touched the fox. */
export function hitFox(s: GameState): ActionResult & { gone: boolean } {
  const { visit } = s.fox
  if (s.over || !visit) return { ok: false, message: '', gone: false }
  visit.hits++
  if (visit.hits < CONFIG.fox.hits && !dogGuards(s)) return { ok: true, message: `Hit! ${CONFIG.fox.hits - visit.hits} more.`, gone: false }
  leave(s)
  did(s, 'fox')
  return { ok: true, message: 'The fox ran away!', gone: true }
}
/** Nobody is there to guard the birds, so the fox keeps away until a while after someone is back. */
export function scareFoxOff(s: GameState) {
  if (s.over) return
  const back = s.day + CONFIG.fox.backDays
  s.fox = { comesOn: s.fox.visit ? back : Math.max(s.fox.comesOn, back), visit: null }
}
