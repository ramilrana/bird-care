import { couldBeReal } from '../save/file'
import { isState } from '../save/save'
import { upgradeSave } from '../save/upgrade'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'

/** The game as it is sent: without the name the child typed. Null when another phone would refuse it. */
export function forOnline(s: GameState): string | null {
  const plain = { ...s, playerName: '' }
  return isState(plain) && couldBeReal(plain) ? JSON.stringify(plain) : null
}
export type Opened = { ok: true; state: GameState } | { ok: false; why: 'update' | 'broken' }
/** A game from the internet is looked at as strictly as a save file. `update` when it was saved by a newer version than this one. */
export function fromOnline(text: string): Opened {
  try {
    const raw = JSON.parse(text)
    if (Number.isInteger(raw?.version) && raw.version > newGame('girl').version) return { ok: false, why: 'update' }
    const state = upgradeSave(raw)
    return isState(state) && couldBeReal(state) ? { ok: true, state } : { ok: false, why: 'broken' }
  } catch {
    return { ok: false, why: 'broken' }
  }
}
