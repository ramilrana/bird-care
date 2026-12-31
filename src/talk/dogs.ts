import { DOG_LINES, type DogOccasion } from './lines'
import { say } from './talk'

export interface DogNear {
  id: string
  /** Meters from the player. */
  distance: number
  pup: boolean
  hungry: boolean
}
export interface DogsAround {
  /** The dogs that can be seen now. */
  dogs: DogNear[]
  name: string
  /** Nobody speaks: the fox is out, or the player reads. */
  quiet: boolean
  /** A bird is speaking, or has just spoken. */
  taken: boolean
  /** A pup is on its way. */
  love: boolean
}
const NEAR = 3
const GONE = 60
/** They are near nearly always, so they speak less often than birds: seconds between, at least the first and up to the second more. */
const REST = [45, 30]
/** After waiting for a bird, or after the last thing a dog said. */
const BREATH = 4
const PET_CHANCE = 1 / 3
const PUP: Partial<Record<DogOccasion, DogOccasion>> = { hello: 'pupHello', back: 'pupHello', pet: 'pupPet', chatter: 'pupChatter' }

/** Decides which dog says what, and when. The birds come first. */
export function createDogTalk(random: () => number) {
  let now = 0
  let wait = 0
  let nearAt = -Infinity
  let back = false
  let thanks = false
  let petted: string | null = null
  let spokeAt = -Infinity
  let last = ''
  const pick = <T>(list: T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]
  return {
    /** Call it for each picture. */
    update(dt: number, { dogs, name, quiet, taken, love }: DogsAround): { dogId: string; text: string } | null {
      now += dt
      wait -= dt
      const touched = petted
      petted = null
      const near = dogs.filter((d) => d.distance <= NEAR)
      if (quiet || taken) {
        if (near.length && nearAt > -Infinity) nearAt = now
        wait = Math.max(wait, BREATH)
        return null
      }
      const speak = (list: DogNear[], occasion: DogOccasion) => {
        const dog = pick(list)
        const own = (dog.pup && PUP[occasion]) || occasion
        last = pick(DOG_LINES[own].map((l) => say(l, name)).filter((l) => l !== last))
        wait = REST[0] + random() * REST[1]
        spokeAt = now
        return { dogId: dog.id, text: last }
      }
      const own = dogs.find((d) => d.id === touched)
      if (own && now - spokeAt >= BREATH && random() < PET_CHANCE) return speak([own], 'pet')
      if (!near.length) return null
      const first = now - nearAt > GONE
      nearAt = now
      if (thanks) {
        thanks = false
        return speak(near, 'thanks')
      }
      const hungry = near.filter((d) => d.hungry)
      if (first || back) {
        const how = back ? 'back' : 'hello'
        back = false
        return hungry.length ? speak(hungry, 'hungry') : speak(near, how)
      }
      if (wait > 0) return null
      if (hungry.length) return speak(hungry, 'hungry')
      const parents = near.filter((d) => !d.pup)
      return love && parents.length && random() < 0.4 ? speak(parents, 'love') : speak(near, 'chatter')
    },
    /** The player was away for a good while. */
    cameBack: () => void (back = true),
    /** The bowl was filled. */
    thanked: () => void (thanks = true),
    petted: (dogId: string) => void (petted = dogId),
  }
}
