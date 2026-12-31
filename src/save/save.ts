import { CONFIG } from '../sim/config'
import { GUIDE_STEPS } from '../sim/guide'
import { AT_ONCE, GOAL_IDS, GOALS } from '../sim/goals'
import { BREED_IDS, ITEM_IDS, type GameState, type GoalId } from '../sim/types'
import { upgradeSave } from './upgrade'

export interface Loaded {
  state: GameState
  savedAt: number
  from: 'main' | 'backup'
}
/** 'failed' when the browser would not store it, 'taken' when another tab has saved since this one loaded. */
export type SaveResult = 'saved' | 'failed' | 'taken'
export interface SaveStore {
  save(s: GameState, now: number): SaveResult
  load(): Loaded | null
  /** There is a save, but neither it nor its backup can be read. */
  unreadable(): boolean
  clear(): void
}
export const KEY = 'bird-care.save'
export const PREVIOUS_KEY = 'bird-care.save.previous'

const amount = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0
const isSex = (x: unknown) => x === 'male' || x === 'female'

const isEgg = (e: any) => typeof e?.id === 'string' && typeof e.look === 'string' && isSex(e.sex) && amount(e.progress)
const isClutch = (x: any) => BREED_IDS.includes(x?.breed) && typeof x.cageId === 'string' && amount(x.progress) && Array.isArray(x.pair) && x.pair.length === 2 && x.pair.every(isEgg)

/** Three now, and every goal there is exactly once. */
const isGoals = (g: any) => {
  if (!Array.isArray(g?.now) || !Array.isArray(g.later) || g.now.length !== AT_ONCE || !g.rest || typeof g.rest !== 'object') return false
  if (!Object.entries(g.rest).every(([id, day]) => GOAL_IDS.includes(id as GoalId) && amount(day))) return false
  const ids = [...g.now.map((x: any) => x?.id), ...g.later]
  return ids.length === GOAL_IDS.length && GOAL_IDS.every((id) => ids.includes(id)) && g.now.every((x: any) => Number.isInteger(x.count) && x.count >= 0 && x.count <= GOALS[x.id as GoalId].need)
}

export function isState(s: any): s is GameState {
  return (
    s?.version === 10 &&
    (s.gender === 'girl' || s.gender === 'boy') &&
    typeof s.over === 'boolean' &&
    [s.day, s.coins, s.coinsEarned, s.graceDays, s.seed, s.nextId, s.birdsRaised].every(amount) &&
    [s.lastHelpDay, s.lastMateGiftDay].every((d) => d === null || amount(d)) &&
    ['food', 'water', 'treats', 'medicine', 'bones', 'droppings'].every((k) => amount(s.stock?.[k])) &&
    amount(s.fox?.comesOn) &&
    (s.fox.visit === null || (typeof s.fox.visit?.cageId === 'string' && (s.fox.visit?.left === null || amount(s.fox.visit?.left)) && [s.fox.visit.hits, s.fox.visit.guarded, s.fox.visit.out].every(amount) && s.fox.visit.hits < CONFIG.fox.hits)) &&
    Array.isArray(s.dogs) &&
    s.dogs.length <= CONFIG.dog.most &&
    s.dogs.every((d: any) => typeof d?.id === 'string' && typeof d.name === 'string' && isSex(d.sex) && typeof d.born === 'boolean' && typeof d.kept === 'boolean' && amount(d.ageDays) && amount(d.food) && d.food <= 100) &&
    amount(s.bowl) &&
    s.bowl <= CONFIG.dog.familyBowl &&
    amount(s.pup) &&
    s.pup <= 1 &&
    typeof s.playerName === 'string' &&
    (s.quiz?.lastPaidDay === null || amount(s.quiz?.lastPaidDay)) &&
    [s.quiz.right, s.quiz.wrong].every((l) => Array.isArray(l) && l.every((id: unknown) => typeof id === 'string')) &&
    (s.incubator === null || s.incubator?.eggs === null || isClutch(s.incubator?.eggs)) &&
    (s.guide === null || (Array.isArray(s.guide) && s.guide.length > 0 && s.guide.every((x: any) => GUIDE_STEPS.includes(x)) && new Set(s.guide).size === s.guide.length)) &&
    (s.gift?.last === null || Number.isInteger(s.gift?.last)) &&
    Number.isInteger(s.gift.next) &&
    s.gift.next in CONFIG.gifts &&
    isGoals(s.goals) &&
    Array.isArray(s.album) &&
    s.album.every((look: unknown) => typeof look === 'string') &&
    Array.isArray(s.raised) &&
    s.raised.every((id: any) => BREED_IDS.includes(id)) &&
    Array.isArray(s.cages) &&
    s.cages.length > 0 &&
    s.cages.every(
      (c: any) =>
        typeof c?.id === 'string' &&
        [c.feeder, c.bottle, c.droppings, c.basket, c.laying].every(amount) &&
        Array.isArray(c.items) &&
        c.items.every((id: any) => ITEM_IDS.includes(id)) &&
        new Set(c.items).size === c.items.length &&
        Array.isArray(c.eggs) &&
        c.eggs.every(isEgg) &&
        Array.isArray(c.birds) &&
        c.birds.every((b: any) => ['id', 'name', 'look'].every((k) => typeof b?.[k] === 'string') && BREED_IDS.includes(b.breed) && isSex(b.sex) && (b.sickDays === null || amount(b.sickDays)) && (b.place === 'parent' || b.place === 'young') && [b.gifted, b.grown, b.kept].every((x) => typeof x === 'boolean') && [b.petting?.day, b.petting?.times].every(amount) && [b.ageDays, b.hunger, b.thirst, b.happiness, b.health, b.droppingProgress].every(amount)),
    )
  )
}

interface Saved {
  state: GameState
  savedAt: number
  /** The tab that wrote it. */
  session?: string
}
function read(text: string | null): Saved | null {
  if (!text) return null
  try {
    const x = JSON.parse(text)
    const state = upgradeSave(x?.state)
    return amount(x?.savedAt) && isState(state) ? { ...x, state } : null
  } catch {
    return null
  }
}

/** `session` names this tab, so two tabs cannot overwrite each other. */
export function createSaveStore(storage: Storage | null, session: string): SaveStore {
  let loadedFrom: string | undefined
  const get = (key: string) => {
    try {
      return storage?.getItem(key) ?? null
    } catch {
      return null
    }
  }
  return {
    save(state, now) {
      if (!storage) return 'failed'
      try {
        const current = get(KEY)
        const known = read(current)
        if (known && known.session !== session && known.session !== loadedFrom) return 'taken'
        if (known) storage.setItem(PREVIOUS_KEY, current!)
        storage.setItem(KEY, JSON.stringify({ savedAt: now, session, state }))
        return 'saved'
      } catch {
        return 'failed'
      }
    },
    load() {
      const main = read(get(KEY))
      const found = main ?? read(get(PREVIOUS_KEY))
      if (!found) return null
      loadedFrom = found.session
      return { state: found.state, savedAt: found.savedAt, from: main ? 'main' : 'backup' }
    },
    unreadable() {
      const texts = [get(KEY), get(PREVIOUS_KEY)]
      return texts.some(Boolean) && !texts.some((t) => read(t))
    },
    clear() {
      try {
        storage?.removeItem(KEY)
        storage?.removeItem(PREVIOUS_KEY)
      } catch {
        // Nothing was stored, so there is nothing to remove.
      }
    },
  }
}
