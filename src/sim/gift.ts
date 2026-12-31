import type { ActionResult } from './actions'
import { CONFIG } from './config'
import type { GameState } from './types'
import { plural } from './words'

/** A number for each day of the device's own calendar, one more for each day later. */
export const calendarDay = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000

const comingUp = (s: GameState) => Object.entries(CONFIG.gifts[s.gift.next])[0] as [what: 'coins' | 'food' | 'treats' | 'medicine' | 'water', n: number]
/** "50 coins", "10 food". */
export function giftText(s: GameState): string {
  const [what, n] = comingUp(s)
  return what === 'coins' ? plural(n, 'coin') : `${n} ${what}`
}

/** One for each day. A last day that lies far ahead means the clock was wrong then, and must not stop the gifts until it comes. */
export function giftReady(s: GameState, today: number): boolean {
  const { last } = s.gift
  return !s.over && (last === null || today > last || last - today >= 2)
}
export function takeGift(s: GameState, today: number): ActionResult {
  if (s.over) return { ok: false, message: 'The game is over.' }
  if (!giftReady(s, today)) return { ok: false, message: 'Come back tomorrow for your next gift.' }
  const message = `Your gift: ${giftText(s)}!`
  const [what, n] = comingUp(s)
  if (what === 'coins') {
    s.coins += n
    s.coinsEarned += n
  } else s.stock[what] += n
  s.gift = { last: today, next: (s.gift.next + 1) % CONFIG.gifts.length }
  return { ok: true, message }
}
