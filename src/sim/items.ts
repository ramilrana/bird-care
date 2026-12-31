import type { ActionResult } from './actions'
import { homeKind } from './cages'
import { CONFIG } from './config'
import { did } from './goals'
import { ITEM_IDS, type Cage, type GameState, type ItemId } from './types'
import { missing, plural } from './words'

export interface Item {
  id: ItemId
  name: string
  /** The name within a sentence. */
  one: string
  effect: string
  coins: number
}
const TEXT: Record<ItemId, [name: string, one: string, effect: string]> = {
  feeder2: ['Second feeder', 'a second feeder', 'Holds twice as much food'],
  bottle2: ['Second bottle', 'a second bottle', 'Holds twice as much water'],
  ladder: ['Ladder', 'a ladder', 'Happiness falls 10% slower'],
  shelf: ['Play shelf', 'a play shelf', 'Happiness falls 10% slower'],
  swing: ['Swing', 'a swing', 'Happiness falls 15% slower'],
  hoop: ['Hoop', 'a hoop', 'Happiness falls 15% slower'],
  forage: ['Foraging tray', 'a foraging tray', 'Happiness falls 20% slower'],
  bath: ['Bath', 'a bath', 'Birds fall sick 30% less often'],
  covers: ['Rain covers', 'rain covers', 'Birds fall sick 30% less often'],
  nest2: ['Extra nest box', 'an extra nest box', 'Eggs come 25% sooner'],
}
export const ITEMS: readonly Item[] = ITEM_IDS.map((id) => {
  const [name, one, effect] = TEXT[id]
  return { id, name, one, effect, coins: CONFIG.items[id].coins }
})

export const owns = (c: Cage, id: ItemId) => c.items.includes(id)
/** What is left of something after everything in the cage has taken its share off. */
const left = (c: Cage, what: 'joy' | 'sickness' | 'laying') =>
  1 - c.items.reduce((sum, id) => sum + ((CONFIG.items[id] as { [k in typeof what]?: number })[what] ?? 0), 0)

export const joyLoss = (c: Cage) => left(c, 'joy')
export const sicknessShare = (c: Cage) => left(c, 'sickness')
export const layingShare = (c: Cage) => left(c, 'laying')
export const capacityOf = (c: Cage, what: 'feeder' | 'bottle') => CONFIG.cage.capacity * (owns(c, `${what}2`) ? 2 : 1)

export function buyItem(s: GameState, cageId: string, id: ItemId): ActionResult {
  const no = (message: string): ActionResult => ({ ok: false, message })
  if (s.over) return no('The game is over.')
  const cage = s.cages.find((c) => c.id === cageId)
  const item = ITEMS.find((i) => i.id === id)
  if (!cage || !item) return no('That is not here.')
  if (owns(cage, id)) return no(`The ${homeKind(cageId)} already has ${item.one}.`)
  const short = missing(s.coins, item.coins)
  if (short) return no(short)
  s.coins -= item.coins
  cage.items.push(id)
  did(s, 'upgrade')
  return { ok: true, message: `You bought ${item.one}.` }
}

/** "the swing", "the rain covers". */
export const theItem = (id: ItemId) => `the ${TEXT[id][1].replace(/^an? /, '')}`
/** Half of what was paid. */
export const itemRefund = (id: ItemId) => Math.floor(CONFIG.items[id].coins / 2)
export function sellItem(s: GameState, cageId: string, id: ItemId): ActionResult {
  const no = (message: string): ActionResult => ({ ok: false, message })
  if (s.over) return no('The game is over.')
  const cage = s.cages.find((c) => c.id === cageId)
  if (!cage || !owns(cage, id)) return no('That is not here.')
  cage.items = cage.items.filter((x) => x !== id)
  // What no longer fits goes back to the stock. A part of a portion counts as a whole one, so nothing is lost.
  for (const [place, stock] of [['feeder', 'food'], ['bottle', 'water']] as const) {
    const over = cage[place] - capacityOf(cage, place)
    if (over <= 0) continue
    s.stock[stock] += Math.ceil(over - 1e-6)
    cage[place] -= over
  }
  const coins = itemRefund(id)
  s.coins += coins
  return { ok: true, message: `You sold ${theItem(id)} for ${plural(coins, 'coin')}.` }
}
