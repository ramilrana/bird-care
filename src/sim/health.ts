import { CONFIG } from './config'
import { sicknessShare } from './items'
import { chance } from './random'
import { cleanliness, type Bird, type Cage, type GameState, type SimEvent } from './types'

export const isSick = (b: Bird) => b.sickDays !== null

/** How likely a well bird is to fall sick within a game day. */
export function sickChance(b: Bird, c: Cage): number {
  const { base, dirtiest, cleanEnough, mate, most } = CONFIG.sickness
  const dirt = Math.max(0, (cleanEnough - cleanliness(c)) / cleanEnough)
  let risk = base + (dirtiest - base) * dirt
  if (c.birds.some((x) => x !== b && isSick(x))) risk += mate
  if (b.happiness < CONFIG.poorCare.unhappyUnder) risk *= 2
  if (b.health <= 50) risk *= 2
  return Math.min(most, risk) * sicknessShare(c)
}

/** Whether a stretch of time ends in a later part of the day than it began, so chance is asked once for each part. */
export const checkDue = (before: number, after: number) => {
  const part = (day: number) => Math.floor(day * CONFIG.sickness.checksPerDay + 1e-6)
  return part(after) > part(before)
}
/** One check for every well bird in a cage. */
export function catchSickness(s: GameState, c: Cage): SimEvent[] {
  if (s.day < CONFIG.sickness.freeDays) return []
  return c.birds.flatMap((b): SimEvent[] => {
    if (isSick(b) || chance(s) >= 1 - (1 - sickChance(b, c)) ** (1 / CONFIG.sickness.checksPerDay)) return []
    b.sickDays = 0
    return [{ type: 'sick', birdId: b.id, name: b.name }]
  })
}

/** Moves one bird's health on. In the `safe` time after an absence it cannot fall. */
export function stepHealth(b: Bird, c: Cage, dt: number, safe: boolean): SimEvent[] {
  const { needs, sickness, poorCare } = CONFIG
  const events: SimEvent[] = []
  if (b.sickDays !== null) {
    const cared = b.hunger > 0 && b.thirst > 0 && cleanliness(c) >= sickness.cleanEnough
    // Nobody could clean or refill while away, so the safe time keeps the days already counted.
    if (cared) b.sickDays += dt
    else if (!safe) b.sickDays = 0
    if (b.sickDays >= sickness.recoverDays) {
      b.sickDays = null
      events.push({ type: 'recovered', birdId: b.id, name: b.name })
    }
  }
  const danger = (b.hunger <= 0 ? needs.starving : 0) + (b.thirst <= 0 ? needs.parched : 0) + (isSick(b) ? sickness.healthFall : 0)
  const neglect = (cleanliness(c) <= poorCare.dirtyAt ? poorCare.fall : 0) + (b.happiness < poorCare.unhappyUnder ? poorCare.fall : 0)
  const before = b.health
  if (!danger && !neglect) b.health = Math.min(100, before + needs.heal * dt)
  else if (safe) return events
  // Poor care weakens a bird but cannot kill it, and adds nothing to a real danger.
  else if (danger) b.health = Math.max(0, before - danger * dt)
  else if (before > poorCare.floor) b.health = Math.max(poorCare.floor, before - neglect * dt)
  for (const level of [50, 25] as const) if (before > level && b.health <= level) events.push({ type: 'healthWarning', birdId: b.id, name: b.name, level })
  return events
}
