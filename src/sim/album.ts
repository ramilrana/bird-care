import { BREEDS, breedOfLook, lookName } from './breeds'
import { CONFIG } from './config'
import { did } from './goals'
import { BREED_IDS, type GameState, type SimEvent } from './types'
import { and, plural } from './words'

/** Every color there is, by species: the places of the album. */
export const ALL_LOOKS: readonly string[] = BREED_IDS.flatMap((id) => BREEDS[id].colors.map((c) => c.look))
/** The colors of the grown birds that live here now, each once. */
export const grownLooks = (s: GameState) => [...new Set(s.cages.flatMap((c) => c.birds.filter((b) => b.grown).map((b) => b.look)))]

export type Sticker = Extract<SimEvent, { type: 'sticker' }>
/** Finds the grown birds of a new color, wherever they came from, and pays for each. */
export function stepAlbum(s: GameState): Sticker[] {
  const found: Sticker[] = []
  for (const c of s.cages)
    for (const { grown, look } of c.birds) {
      if (!grown || s.album.includes(look)) continue
      s.album.push(look)
      const species = BREEDS[breedOfLook(look)].colors.every((x) => s.album.includes(x.look))
      const all = ALL_LOOKS.every((x) => s.album.includes(x))
      const { album } = CONFIG
      const coins = album.sticker + (species ? album.species : 0) + (all ? album.all : 0)
      s.coins += coins
      s.coinsEarned += coins
      did(s, 'sticker')
      found.push({ type: 'sticker', look, coins, species, all })
    }
  return found
}
/** "New sticker: Violet lovebird. 100 coins!", and what is complete with it. */
export function stickerNews(found: Sticker[]): string {
  const looks = found.map((x) => x.look)
  const complete = found.some((x) => x.all) ? ' Your album is full!' : found.flatMap((x) => (x.species ? [` You have every color of ${BREEDS[breedOfLook(x.look)].many}!`] : [])).join('')
  return `${looks.length > 3 ? `${looks.length} new stickers` : `New sticker${looks.length > 1 ? 's' : ''}: ${and(looks.map(lookName))}`}. ${plural(found.reduce((n, x) => n + x.coins, 0), 'coin')}!${complete}`
}
