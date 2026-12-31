import { isSick } from '../sim/health'
import { CONFIG } from '../sim/config'
import type { Bird, Breed, Cage } from '../sim/types'
import { capital } from '../sim/words'
import { GREY, LINES, type Occasion } from './lines'

export interface Around {
  /** The home drawn in full, or null when there is none to listen to. */
  cage: Cage | null
  /** Meters from the player to it. */
  distance: number
  name: string
  /** By the clock of the device, from 0 to 23. */
  hour: number
  /** The birds that can be seen now. */
  seen: string[]
  /** Nobody speaks: the fox is out, or the player reads. */
  quiet: boolean
}
export interface Said {
  birdId: string
  text: string
  /** Whose call goes with it. */
  call: Breed | null
}
const NEAR = 3
/** Seconds away from a home before it greets again. */
const GONE = 60
/** After the welcome, before a bird says what it needs. */
const THEN = 5
/** Seconds between chatter: at least the first, and up to the second more. */
const REST = [20, 15]
/** Seconds that a bubble stays, in which a petted bird says nothing. */
const SHOWN = 4
/** How often a petted bird says something. */
const PET_CHANCE = 1 / 3

/** A line with the child's name in it, or without one when it is not known. */
export function say(line: string, name: string): string {
  if (name) return line.replace('{name}', () => name)
  return capital(line.replace(/^\{name\}! /, '').replace(/, \{name\}(?= is )/, '! My friend').replace(/, \{name\}/, ''))
}
const needOf = (b: Bird): Occasion | null => {
  const { minValue: low } = CONFIG.breeding
  return isSick(b) ? 'sick' : b.hunger < low ? 'hungry' : b.thirst < low ? 'thirsty' : b.happiness < low ? 'sad' : null
}
const timeOf = (hour: number): Occasion => (hour < 5 ? 'evening' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening')

/** Decides which bird says what, and when. It knows nothing of how it is shown. */
export function createTalk(random: () => number) {
  let now = 0
  /** When each home last had the player near. */
  const near = new Map<string, number>()
  let wait = 0
  let back = false
  /** The welcome was said, and what they need comes next. */
  let then = false
  let thanks: { cageId: string; occasion: Occasion } | null = null
  let last = ''
  let spokeAt = -Infinity
  let petted: string | null = null
  const pick = <T>(list: T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]

  const speak = (birds: Bird[], occasions: Occasion[], name: string, call = false): Said => {
    const bird = pick(birds)
    const lines = occasions.flatMap((o) => [...LINES[o], ...(bird.breed === 'africanGrey' ? (GREY[o] ?? []) : [])]).map((l) => say(l, name))
    last = pick(lines.filter((l) => l !== last))
    wait = REST[0] + random() * REST[1]
    spokeAt = now
    return { birdId: bird.id, text: last, call: call ? bird.breed : null }
  }
  return {
    /** Call it for each picture. */
    update(dt: number, { cage, distance, name, hour, seen, quiet }: Around): Said | null {
      now += dt
      wait -= dt
      const thanked = thanks
      thanks = null
      const touched = petted
      petted = null
      if (!cage) return null
      // Reading beside a home is not leaving it.
      if (quiet) {
        if (distance <= NEAR && near.has(cage.id)) near.set(cage.id, now)
        return null
      }
      const birds = cage.birds.filter((b) => b.grown && seen.includes(b.id))
      if (!birds.length) return null
      if (thanked?.cageId === cage.id) {
        then = false
        return speak(birds, [thanked.occasion], name)
      }
      const own = birds.find((b) => b.id === touched)
      if (own && now - spokeAt >= SHOWN && random() < PET_CHANCE) return speak([own], ['pet'], name)
      if (distance > NEAR) return null
      const before = near.get(cage.id)
      near.set(cage.id, now)
      const needy = birds.filter(needOf)
      const need = () => {
        const bird = pick(needy)
        return speak([bird], [needOf(bird)!], name)
      }
      if (back) {
        back = false
        const said = speak(birds, ['back'], name, true)
        if (needy.length) [then, wait] = [true, THEN]
        return said
      }
      if (then && wait <= 0) {
        then = false
        if (needy.length) return need()
      }
      if (before === undefined || now - before > GONE) return needy.length ? need() : speak(birds, random() < 0.5 ? ['hello'] : [timeOf(hour)], name, true)
      if (wait > 0) return null
      return needy.length ? need() : speak(birds, ['chatter'], name)
    },
    /** The player was away for a good while. */
    cameBack: () => void (back = true),
    petted: (birdId: string) => void (petted = birdId),
    thank: (cageId: string, occasion: Occasion) => void (thanks = { cageId, occasion }),
  }
}
