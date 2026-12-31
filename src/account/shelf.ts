import { isState } from '../save/save'
import { upgradeSave } from '../save/upgrade'
import type { GameState } from '../sim/types'

export interface OnShelf {
  id: string
  /** When it was put there, in milliseconds. */
  at: number
  /** The account it belongs to, or null. */
  nick: string | null
  why: string
  day: number
  birds: number
  dogs: number
  coins: number
}
export interface PutOptions {
  /** All of it is online too, or the player gave it up. So it is the first to go when the shelf is full. */
  spare?: boolean
  /** The one that is taken down in the same moment. */
  without?: string
}
export interface Shelf {
  /** False when there was no room. Then nothing on the shelf has changed. */
  put(state: GameState, why: string, nick: string | null, options?: PutOptions): boolean
  /** The newest first. */
  list(): OnShelf[]
  read(id: string): GameState | null
  drop(id: string): boolean
  /** The games of that account belong to nobody any more. */
  free(nick: string): void
  /** For taking the last change back, when what it was for did not happen. */
  snapshot(): string | null
  restore(before: string | null): void
}
export const SHELF_KEY = 'bird-care.shelf'
/** Spare games, and all together. */
const MOST = { spare: 3, all: 8 }
const KEEP_MS = 30 * 86_400_000
export const summary = (s: GameState) => ({ day: Math.floor(s.day) + 1, birds: s.cages.reduce((n, c) => n + c.birds.length, 0), dogs: s.dogs.length, coins: Math.floor(s.coins) })

/** Games that were put aside when another one was chosen. They stay on this phone. One that is nowhere else is never thrown away unasked before its time. */
export function createShelf(storage: Storage | null, now: () => number): Shelf {
  type Kept = { id: string; at: number; nick: string | null; why: string; spare?: boolean; state: unknown }
  const all = (): Kept[] => {
    try {
      const list = JSON.parse(storage?.getItem(SHELF_KEY) ?? '[]')
      return Array.isArray(list) ? list.filter((x) => typeof x?.id === 'string' && isState(upgradeSave(x.state))) : []
    } catch {
      return []
    }
  }
  const write = (list: Kept[]) => {
    try {
      storage!.setItem(SHELF_KEY, JSON.stringify(list))
      return true
    } catch {
      return false
    }
  }
  /** By the clock of the phone, which a child may have changed. So an old game is only hidden, and goes when its place is needed. */
  const old = (x: Kept) => now() - x.at >= KEEP_MS && x.at > 1_600_000_000_000
  return {
    put(state, why, nick, { spare = false, without } = {}) {
      let list = [{ id: `${now()}-${Math.random().toString(36).slice(2)}`, at: now(), nick, why, spare, state }, ...all().filter((x) => x.id !== without)]
      const last = (what: (x: Kept) => boolean) => list.map((x, i) => (i > 0 && what(x) ? i : -1)).filter((i) => i > 0).at(-1)
      const remove = (i: number) => (list = list.filter((_, k) => k !== i))
      while (list.filter((x) => x.spare).length > MOST.spare) {
        const i = last((x) => !!x.spare)
        if (i === undefined) break
        remove(i)
      }
      while (list.length > MOST.all) {
        const i = last((x) => !!x.spare) ?? last(old)
        if (i === undefined) return false
        remove(i)
      }
      return !!storage && write(list)
    },
    list: () =>
      all()
        .filter((x) => !old(x))
        .map(({ state, spare: _, ...x }) => ({ ...x, ...summary(upgradeSave(state) as GameState) })),
    read: (id) => (upgradeSave(all().find((x) => x.id === id)?.state) as GameState | undefined) ?? null,
    drop: (id) => write(all().filter((x) => x.id !== id)),
    free: (nick) => void write(all().map((x) => (x.nick === nick ? { ...x, nick: null, spare: false } : x))),
    snapshot() {
      try {
        return storage?.getItem(SHELF_KEY) ?? null
      } catch {
        return null
      }
    },
    restore(before) {
      try {
        if (before === null) storage?.removeItem(SHELF_KEY)
        else storage?.setItem(SHELF_KEY, before)
      } catch {
        // Then one more game stays on the shelf.
      }
    },
  }
}
