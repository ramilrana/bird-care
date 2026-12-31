import { isSick } from '../sim/health'
import type { Cage, SimEvent } from '../sim/types'
import type { SoundId } from './sounds'

export interface Heard {
  /** The nearest home, or null when no bird should be heard. */
  cage: Cage | null
  /** Meters from the listener to it. */
  distance: number
  nestOpen: boolean
  /** Meters to a dog that is barking at the fox, or null. */
  dogBarks: number | null
}
/** Seconds between calls: at least the first, and up to the second more. */
const BIRD_REST = [5, 7]
const DOG_REST = [2.5, 2]
const NEAR = 1.5
const TOO_FAR = 12
const loudness = (metres: number) => (metres > TOO_FAR ? 0 : Math.min(1, NEAR / metres))

/** Decides which animal calls when. */
export function createCalls(random: () => number) {
  const rest = ([least, more]: number[]) => least + random() * more
  let bird = 1 + random() * 3
  let dog = 0
  return {
    update(dt: number, { cage, distance, nestOpen, dogBarks }: Heard): { id: SoundId; volume: number }[] {
      const calls: { id: SoundId; volume: number }[] = []
      bird -= dt
      if (bird <= 0) {
        bird = rest(BIRD_REST)
        const well = (cage?.birds ?? []).filter((b) => !isSick(b))
        const chicks = well.filter((b) => !b.grown)
        const from = nestOpen && chicks.length ? chicks : well
        const one = from[Math.floor(random() * from.length)]
        const volume = loudness(distance)
        if (one && volume) calls.push({ id: one.grown ? one.breed : 'chicks', volume })
      }
      dog = dogBarks === null ? 0 : dog - dt
      if (dogBarks !== null && dog <= 0) {
        dog = rest(DOG_REST)
        const volume = loudness(dogBarks)
        if (volume) calls.push({ id: 'dog', volume })
      }
      return calls
    },
  }
}

/** What is heard of the things that happen by themselves. */
export function soundsOf(events: SimEvent[]): SoundId[] {
  const heard: SoundId[] = []
  if (events.some((e) => ['hatched', 'sticker', 'pupBorn'].includes(e.type))) heard.push('chime')
  if (events.some((e) => e.type === 'foxOut')) heard.push('fox')
  return heard
}
