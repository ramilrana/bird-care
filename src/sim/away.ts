import { advance } from './advance'
import type { Sticker } from './album'
import { CONFIG } from './config'
import { scareFoxOff } from './fox'
import { isSick } from './health'
import { pupWaits } from './pups'
import { droppingsIn, type GameState } from './types'

export interface AwayReport {
  realMs: number
  gameDays: number
  feederEmpty: boolean
  bottleEmpty: boolean
  /** Which cages and aviaries those are, when there is more than one. */
  feederCages?: string[]
  bottleCages?: string[]
  /** Names of birds that need food or water. */
  hungry: string[]
  thirsty: string[]
  sick: string[]
  /** There are dogs, and nothing left for them to eat. */
  bowlEmpty: boolean
  droppings: number
  /** Names of those who hatched and are still growing, and the homes they are in. */
  hatched: string[]
  hatchedIn: string[]
  /** Names of young that grew up. */
  grown: string[]
  /** New colors in the album. */
  stickers: Sticker[]
  /** Names of pups that grew up. */
  dogsGrown: string[]
  /** The pup that is too hungry to grow. */
  pupWaits: string | null
}

/** One report for two absences, when the first was never read. */
export const joinReports = (a: AwayReport, b: AwayReport): AwayReport => ({
  ...b,
  realMs: a.realMs + b.realMs,
  gameDays: a.gameDays + b.gameDays,
  hatched: [...a.hatched, ...b.hatched].filter((name) => !b.grown.includes(name)),
  hatchedIn: [...new Set([...a.hatchedIn, ...b.hatchedIn])],
  grown: [...a.grown, ...b.grown],
  stickers: [...a.stickers, ...b.stickers],
  dogsGrown: [...a.dogsGrown, ...b.dogsGrown],
})

/** Slow time: birds hatch, grow and leave droppings, use up food and water even more slowly, and cannot be hurt. */
export function applyAway(s: GameState, realMs: number): AwayReport {
  const { away, dayMs } = CONFIG
  const ms = realMs > 0 ? realMs : 0
  const gameDays = s.over ? 0 : Math.min(away.maxDays, ms / away.slowdown / dayMs)
  const events = advance(s, gameDays, { needPace: away.needPace, needFloor: away.needFloor, happinessFloor: away.happinessFloor, maxDroppings: away.floorDroppings, basket: true, healthMoves: false })
  scareFoxOff(s)
  if (gameDays > 0 && ms >= away.minMsForGrace) s.graceDays = away.graceDays
  const grown = events.flatMap((e) => (e.type === 'grown' ? [e.name] : []))
  const broods = events.flatMap((e) => (e.type === 'hatched' ? [{ cageId: e.cageId, names: e.names.filter((name) => !grown.includes(name)) }] : [])).filter((b) => b.names.length)
  const stickers = events.flatMap((e) => (e.type === 'sticker' ? [e] : []))
  const birds = s.cages.flatMap((c) => c.birds)
  const empty = (what: 'feeder' | 'bottle') => s.cages.filter((c) => c.birds.length > 0 && c[what] <= 0).map((c) => c.id)
  const where = s.cages.length > 1 ? { feederCages: empty('feeder'), bottleCages: empty('bottle') } : {}
  return {
    ...where,
    realMs: ms,
    gameDays,
    feederEmpty: empty('feeder').length > 0,
    bottleEmpty: empty('bottle').length > 0,
    hungry: birds.filter((b) => b.hunger < 50).map((b) => b.name),
    thirsty: birds.filter((b) => b.thirst < 50).map((b) => b.name),
    sick: birds.filter(isSick).map((b) => b.name),
    bowlEmpty: s.dogs.length > 0 && s.bowl <= 0,
    droppings: s.cages.reduce((n, c) => n + droppingsIn(c), 0),
    hatched: broods.flatMap((b) => b.names),
    hatchedIn: broods.map((b) => b.cageId),
    grown,
    stickers,
    dogsGrown: events.flatMap((e) => (e.type === 'dogGrown' ? [e.name] : [])),
    pupWaits: s.dogs.find(pupWaits)?.name ?? null,
  }
}
