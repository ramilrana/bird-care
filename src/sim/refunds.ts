import type { ActionResult } from './actions'
import { homeKind, homeName, keptCage } from './cages'
import { CONFIG } from './config'
import { itemRefund } from './items'
import { droppingsIn, type GameState } from './types'
import { plural } from './words'

const no = (message: string): ActionResult => ({ ok: false, message })

/** What a bought cage or aviary sells for with its upgrades, and why it cannot be sold, or an empty reason. */
export function homeRefund(s: GameState, cageId: string): { coins: number; reason: string } {
  const home = s.cages.find((c) => c.id === cageId)
  if (!home) return { coins: 0, reason: 'That is not here.' }
  const kind = homeKind(cageId)
  const { aviary } = CONFIG.prices
  // The newest cage was the dearest. Paying back half of that keeps buying and selling from ever earning coins.
  const cages = s.cages.filter((c) => homeKind(c.id) === 'cage').length
  const paid = kind === 'aviary' ? aviary : CONFIG.prices.cages[cages - 2]
  const reason = s.over
    ? 'The game is over.'
    : cageId === 'cage-1'
      ? 'Your first cage stays with you.'
      : home.birds.length || home.eggs.length
        ? `Only an empty ${kind} can be sold.`
        : keptCage(s) === cageId
          ? `This ${kind} waits for the chicks in the incubator.`
          : s.fox.visit?.cageId === cageId
            ? 'Chase the fox away first.'
            : ''
  return { coins: cageId === 'cage-1' ? 0 : paid / 2 + home.items.reduce((sum, id) => sum + itemRefund(id), 0), reason }
}
export function sellHome(s: GameState, cageId: string): ActionResult {
  const { coins, reason } = homeRefund(s, cageId)
  if (reason) return no(reason)
  const home = s.cages.find((c) => c.id === cageId)!
  s.cages = s.cages.filter((c) => c !== home)
  s.stock.food += Math.ceil(home.feeder - 1e-6)
  s.stock.water += Math.ceil(home.bottle - 1e-6)
  s.stock.droppings += droppingsIn(home)
  s.coins += coins
  return { ok: true, message: `You sold ${homeName(cageId)} for ${plural(coins, 'coin')}.` }
}
