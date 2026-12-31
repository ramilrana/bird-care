import { ALL_LOOKS } from '../sim/album'
import { BREEDS, breedOf } from '../sim/breeds'
import { cageNumber, homeKind } from '../sim/cages'
import { CONFIG } from '../sim/config'
import { bowlSize, isGrownDog } from '../sim/dog'
import { capacityOf } from '../sim/items'
import { cleanName } from '../sim/names'
import type { Breed, GameState } from '../sim/types'
import { isState } from './save'
import { upgradeSave } from './upgrade'

const APP = 'bird-care'
/** Real saves are a few kilobytes. */
export const TOO_BIG = 1_000_000

/** Files can be edited by hand, so they must also make sense: a silly one could stop the game from opening. */
export function couldBeReal(s: GameState): boolean {
  const { maxBirds, maxDroppings } = CONFIG.cage
  const birds = s.cages.flatMap((c) => c.birds)
  const clutch = s.incubator?.eggs
  const eggs = [...s.cages.flatMap((c) => c.eggs), ...(clutch?.pair ?? [])]
  const cageIds = s.cages.map((c) => c.id)
  const ids = [...birds, ...eggs].map((x) => x.id)
  const has = (breed: Breed | null, x: { look: string }) => !!breed && BREEDS[breed].colors.some((c) => c.look === x.look)
  const waiting = s.cages.find((c) => c.id === clutch?.cageId)
  const tidy = (name: string) => cleanName(name) === name
  return (
    cageIds.length <= CONFIG.cage.most &&
    new Set(cageIds).size === cageIds.length &&
    new Set(cageIds.map(cageNumber)).size === cageIds.length &&
    cageIds.every((id) => /^(cage|aviary)-[1-9]$/.test(id) && cageNumber(id) <= CONFIG.cage.most) &&
    // The free cage stays for ever, so there is always a home for small birds.
    cageIds.includes('cage-1') &&
    s.cages.every((c) => !breedOf(c) || BREEDS[breedOf(c)!].home === homeKind(c.id)) &&
    s.cages.every((c) => c.birds.length + c.eggs.length <= maxBirds && c.birds.every((b) => b.breed === breedOf(c) && has(b.breed, b)) && c.eggs.every((e) => has(breedOf(c), e))) &&
    (!clutch || (!!waiting && BREEDS[clutch.breed].home === homeKind(waiting.id) && !waiting.birds.length && !waiting.eggs.length && clutch.progress <= 1 && clutch.pair.every((e) => has(clutch.breed, e)) && clutch.pair[0].sex !== clutch.pair[1].sex)) &&
    new Set(s.raised).size === s.raised.length &&
    new Set(s.album).size === s.album.length &&
    s.album.every((look) => ALL_LOOKS.includes(look)) &&
    Object.values(s.goals.rest).every((day) => day <= s.day + CONFIG.goals.restDays) &&
    birds.every((b) => b.petting.times <= CONFIG.petting.timesADay && b.petting.day <= s.day) &&
    new Set(ids).size === ids.length &&
    ids.every((id) => /^(bird|egg)-\d{1,9}$/.test(id) && Number(id.split('-')[1]) < s.nextId) &&
    birds.every((b) => !!b.name && tidy(b.name) && [b.hunger, b.thirst, b.happiness, b.health].every((n) => n <= 100) && b.droppingProgress <= 1 && (b.sickDays ?? 0) <= CONFIG.sickness.recoverDays) &&
    eggs.every((e) => e.progress <= 1) &&
    s.cages.every((c) => c.feeder <= capacityOf(c, 'feeder') && c.bottle <= capacityOf(c, 'bottle') && new Set(c.items).size === c.items.length && c.droppings <= maxDroppings && Number.isInteger(c.basket) && c.basket < 100_000 && c.laying <= 1) &&
    tidy(s.playerName) &&
    s.fox.comesOn < s.day + 10 &&
    (!s.fox.visit || (cageIds.includes(s.fox.visit.cageId) && s.fox.visit.hits < CONFIG.fox.hits && (s.fox.visit.left ?? 0) <= CONFIG.fox.stayDays)) &&
    s.dogs.filter((d) => d.born).length <= 1 &&
    // Of the bought ones there is one of each sex, and they came grown.
    s.dogs.every((d) => d.born || (isGrownDog(d) && d.ageDays >= CONFIG.dog.growDays && s.dogs.filter((x) => !x.born && x.sex === d.sex).length === 1)) &&
    new Set(s.dogs.map((d) => d.id)).size === s.dogs.length &&
    s.dogs.every((d) => /^dog-\d{1,9}$/.test(d.id) && Number(d.id.split('-')[1]) < s.nextId && !!d.name && tidy(d.name)) &&
    s.bowl <= bowlSize(s) &&
    [s.day, s.coins, s.coinsEarned, s.nextId, ...Object.values(s.stock)].every((n) => n < 1e9) &&
    [s.lastHelpDay, s.lastMateGiftDay, s.quiz.lastPaidDay].every((d) => d === null || d <= s.day)
  )
}

export const writeSaveFile = (state: GameState, now: number) => JSON.stringify({ app: APP, savedAt: now, state }, null, 1)

/** The game in a save file, or null when it is not one that can be used. */
export function readSaveFile(text: string): GameState | null {
  if (text.length > TOO_BIG) return null
  try {
    const file = JSON.parse(text)
    const state = upgradeSave(file?.state)
    return file?.app === APP && isState(state) && couldBeReal(state) ? state : null
  } catch {
    return null
  }
}
