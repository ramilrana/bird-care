import type { GuideStep } from './guide'

export type Gender = 'girl' | 'boy'
/** In the order they can be reached. */
export const BREED_IDS = ['lovebird', 'budgie', 'cockatiel', 'conure', 'africanGrey', 'macaw'] as const
export type Breed = (typeof BREED_IDS)[number]

/** Needs and health run from 0 (worst) to 100 (best). */
export interface Bird {
  id: string
  name: string
  breed: Breed
  /** An id from BIRD_LOOKS. */
  look: string
  sex: 'male' | 'female'
  ageDays: number
  /** One of the two starting birds, which can never be sold. */
  original: boolean
  /** The pair live in the parent places. Their young stay until they are sold or move in. */
  place: 'parent' | 'young'
  /** Given by the neighbor, so it can never be sold. */
  gifted: boolean
  /** The player wants to keep it, so nobody asks about selling it again. */
  kept: boolean
  /** The game day of the last touch that made it happier, and how many did that day. */
  petting: { day: number; times: number }
  grown: boolean
  hunger: number
  thirst: number
  happiness: number
  health: number
  /** Null when well. Otherwise the days of good care since it fell sick. */
  sickDays: number | null
  /** How far along the next dropping is, from 0 to 1. */
  droppingProgress: number
}
export interface Dog {
  id: string
  name: string
  sex: 'male' | 'female'
  /** Born here. The others were bought, and are the parents. */
  born: boolean
  ageDays: number
  /** From 0 (starving) to 100. */
  food: number
  /** The player wants to keep it, so nobody asks about selling it again. */
  kept: boolean
}
/** Things bought for a cage, in the order the player sees them. */
export const ITEM_IDS = ['feeder2', 'bottle2', 'ladder', 'shelf', 'swing', 'hoop', 'forage', 'bath', 'covers', 'nest2'] as const
export type ItemId = (typeof ITEM_IDS)[number]
/** See GOALS in goals.ts. */
export type GoalId = 'feed5' | 'pet5' | 'clean3' | 'sellDroppings10' | 'play5' | 'rename1' | 'raise2' | 'quiz3' | 'sellBird1' | 'upgrade1' | 'collect30' | 'raise3' | 'sticker1' | 'fox1' | 'species1'
export interface Egg {
  id: string
  sex: 'male' | 'female'
  look: string
  /** From 0 (just laid) to 1 (ready to hatch). */
  progress: number
}
/** A cage or an aviary. The id says which, and its place along the wall: `cage-1`, `aviary-4`. */
export interface Cage {
  id: string
  birds: Bird[]
  /** Portions left. */
  feeder: number
  bottle: number
  /** On the floor. Only these are dirt. */
  droppings: number
  /** Droppings that fell while the player was away and found no room on the floor. */
  basket: number
  eggs: Egg[]
  /** How close the pair is to laying, from 0 to 1. */
  laying: number
  items: ItemId[]
}
/** A bought pair of eggs, and the empty cage kept for the chicks. The two warm together, so `progress` counts for both. */
export interface Clutch {
  breed: Breed
  cageId: string
  progress: number
  pair: [Egg, Egg]
}
export interface GameState {
  version: 10
  /** Kept on this device only. Empty until the player gives one. */
  playerName: string
  gender: Gender
  /** Game days since the start. */
  day: number
  coins: number
  coinsEarned: number
  stock: { food: number; water: number; treats: number; medicine: number; bones: number; droppings: number }
  cages: Cage[]
  /** Game days left in which health cannot fall, given after time away. */
  graceDays: number
  lastHelpDay: number | null
  /** `comesOn` is the day of the next visit. In a visit, `left` is null until the fox reaches the cage, then the days until it takes a bird. */
  fox: { comesOn: number; visit: { cageId: string; left: number | null; hits: number; guarded: number; out: number } | null }
  /** At most three: two bought ones, and one born here. */
  dogs: Dog[]
  /** Bones in the bowl they share. */
  bowl: number
  /** How near the next pup is, from 0 to 1. */
  pup: number
  /** Null until bought. */
  incubator: { eggs: Clutch | null } | null
  /** Species of which one has grown up here from an egg. */
  raised: Breed[]
  /** Decides what chance brings next. */
  seed: number
  nextId: number
  birdsRaised: number
  lastMateGiftDay: number | null
  /** Ids of questions answered, and the day one last could earn coins. */
  quiz: { lastPaidDay: number | null; right: string[]; wrong: string[] }
  /** What is left of the first-day guide. Null when it is over, or was never needed. */
  guide: GuideStep[] | null
  /** The calendar day of the device on which a gift was last taken, and which of the gifts comes next. */
  gift: { last: number | null; next: number }
  /** The goals asked now, and those that follow, in order. Together they are always all of them. `rest` has the day until which a paid one stays away. */
  goals: { now: { id: GoalId; count: number }[]; later: GoalId[]; rest: Partial<Record<GoalId, number>> }
  /** Colors of which a grown bird has lived here, in the order they were found. */
  album: string[]
  over: boolean
}
export type SimEvent =
  | { type: 'healthWarning'; birdId: string; name: string; level: 50 | 25 }
  | { type: 'sick'; birdId: string; name: string }
  | { type: 'recovered'; birdId: string; name: string }
  | { type: 'died'; birdId: string; name: string }
  | { type: 'laid'; cageId: string }
  | { type: 'hatched'; cageId: string; names: string[] }
  | { type: 'grown'; birdId: string; name: string; look: string }
  /** A color that was not in the album yet. `species` and `all` say what it was the last of. */
  | { type: 'sticker'; look: string; coins: number; species: boolean; all: boolean }
  | { type: 'foxNear' }
  | { type: 'foxOut' }
  | { type: 'foxLeft'; why: 'dog' | 'nothing' }
  | { type: 'snatched'; birdId: string; name: string }
  | { type: 'dogHungry'; name: string }
  | { type: 'pupBorn'; dogId: string; name: string }
  | { type: 'dogGrown'; dogId: string; name: string }
  | { type: 'gameOver' }

export const cleanliness = (c: Cage) => 100 - 10 * c.droppings
/** All there is to collect. */
export const droppingsIn = (c: Cage) => c.droppings + c.basket
