import { CONFIG } from './config'
import { chance, pick } from './random'
import { BREED_IDS, type Bird, type Breed, type Cage, type GameState } from './types'

interface Color {
  look: string
  rare: boolean
  name: string
}
const colors = (common: Record<string, string>, rare: Record<string, string>): Color[] => [
  ...Object.entries(common).map(([look, name]) => ({ look, rare: false, name })),
  ...Object.entries(rare).map(([look, name]) => ({ look, rare: true, name })),
]
/** `one` and `many` are the names within a sentence. */
export type HomeKind = 'cage' | 'aviary'
export const BREEDS: Record<Breed, { name: string; one: string; many: string; home: HomeKind; colors: Color[] }> = {
  lovebird: {
    name: 'Lovebird',
    one: 'lovebird',
    many: 'lovebirds',
    home: 'cage',
    colors: colors({ 'lovebird-green': 'Green', 'lovebird-lutino': 'Yellow' }, { 'lovebird-masked-blue': 'Blue masked', 'lovebird-dutch-blue': 'Dutch blue', 'lovebird-violet': 'Violet' }),
  },
  budgie: { name: 'Budgie', one: 'budgie', many: 'budgies', home: 'cage', colors: colors({ 'budgie-green': 'Green', 'budgie-blue': 'Blue' }, { 'budgie-lutino': 'Yellow' }) },
  cockatiel: { name: 'Cockatiel', one: 'cockatiel', many: 'cockatiels', home: 'cage', colors: colors({ 'cockatiel-grey': 'Grey', 'cockatiel-pearl': 'Pearl' }, { 'cockatiel-lutino': 'Yellow', 'cockatiel-whiteface': 'White-faced' }) },
  conure: { name: 'Conure', one: 'conure', many: 'conures', home: 'cage', colors: colors({ 'conure-green-cheeked': 'Green-cheeked' }, { 'conure-sun': 'Sun' }) },
  africanGrey: { name: 'African grey', one: 'African grey', many: 'African greys', home: 'aviary', colors: colors({ 'african-grey': '' }, {}) },
  macaw: { name: 'Macaw', one: 'macaw', many: 'macaws', home: 'aviary', colors: colors({ 'macaw-scarlet': 'Scarlet', 'macaw-blue-gold': 'Blue-and-gold' }, { 'macaw-green-winged': 'Green-winged' }) },
}
const looks = (breed: Breed, rare: boolean) => BREEDS[breed].colors.filter((c) => c.rare === rare).map((c) => c.look)
const colorOf = (look: string) => BREED_IDS.flatMap((id) => BREEDS[id].colors).find((c) => c.look === look)
/** "Blue budgie". */
export const lookName = (look: string) => `${colorOf(look)?.name ?? 'Unknown'} ${BREEDS[breedOfLook(look)].one}`.trim()
export const isRare = (look: string) => !!colorOf(look)?.rare
export const breedOfLook = (look: string): Breed => BREED_IDS.find((id) => BREEDS[id].colors.some((c) => c.look === look)) ?? 'lovebird'
/** A cage holds one species. Null when it is empty. */
export const breedOf = (c: Cage): Breed | null => c.birds[0]?.breed ?? (c.eggs[0] ? breedOfLook(c.eggs[0].look) : null)
export const commonLook = (s: GameState, breed: Breed) => pick(s, looks(breed, false))

/** Either parent's color, with a small chance of a rare one instead. */
export function childLook(s: GameState, mother: string, father: string): string {
  const rare = looks(breedOfLook(mother), true)
  return chance(s) < CONFIG.breeding.rareChance && rare.length ? pick(s, rare) : pick(s, [mother, father])
}

export const birdPrice = (b: Bird) => CONFIG.breeds[breedOfLook(b.look)].bird * (isRare(b.look) ? CONFIG.prices.rareBonus : 1)
export const eggPrice = (look: string) => CONFIG.breeds[breedOfLook(look)].egg

const NAMES =
  'Kiwi Sunny Peach Olive Basil Clover Berry Coco Poppy Ziggy Fern Biscuit Noodle Pepper Maple Skye Pebble Cricket Honey Juniper Taco Plum Waffle Echo Dandelion Figgy Tango Jelly Moss Papaya Sprout Bubbles Cookie Willow Marble Nugget Lemon Hazel Pickle Star'.split(' ')

/** A name no other animal here has. */
export function newName(s: GameState): string {
  const used = new Set([...s.cages.flatMap((c) => c.birds), ...s.dogs].map((x) => x.name.toLowerCase()))
  for (let round = 1; ; round++) {
    const free = NAMES.map((n) => (round === 1 ? n : `${n} ${round}`)).filter((n) => !used.has(n.toLowerCase()))
    if (free.length) return pick(s, free)
  }
}
