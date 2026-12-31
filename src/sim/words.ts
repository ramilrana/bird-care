import { CONFIG } from './config'

/** "1 coin", "2 coins", "1,500 coins". */
export const plural = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`
/** "a budgie", "an African grey". */
export const aOrAn = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`
/** "a", "a and b", "a, b and c". */
export const and = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** What to say when the player cannot pay, or nothing when they can. */
export function missing(has: number, price: number): string {
  const short = Math.ceil(price - has)
  return short > 0 ? `You need ${plural(short, 'more coin')}.` : ''
}
/** Game days as real minutes of play. */
export function minutesLeft(days: number) {
  const n = Math.round((days * CONFIG.dayMs) / 60_000)
  return n < 1 ? 'less than a minute' : `about ${plural(n, 'minute')}`
}
