import type { SaveStore } from './save/save'
import type { ActionResult } from './sim/actions'
import { advance } from './sim/advance'
import { applyAway, type AwayReport } from './sim/away'
import { CONFIG } from './sim/config'
import { newGame } from './sim/newGame'
import type { Gender, GameState, SimEvent } from './sim/types'

export interface GameDeps {
  store: SaveStore
  /** Real time in milliseconds. */
  now(): number
  onEvents(e: SimEvent[]): void
  /** Called after an absence long enough to be worth a summary. */
  onAway(r: AwayReport): void
  /** Something hatched, grew up or gave a sticker in a shorter absence. */
  onGlance(r: AwayReport): void
  onNotice(text: string): void
  onSaved?(): void
  /** Another tab has newer progress, so this one has stopped. */
  onLostTurn(): void
  /** Nobody has touched the game for a while (true), or someone is back (false). */
  onIdle(idle: boolean): void
  /** Speeds up play for testing. */
  speed?: number
}
export interface Game {
  state: GameState | null
  start(g: Gender, playerName?: string): void
  /** Puts another game in place of this one, as it was when it was written. False when it could not be stored. */
  replace(s: GameState): boolean
  /** Moves play forward to now. Call it on every drawn frame. */
  frame(): void
  /** Time stands still while the player reads or has not started yet. */
  setWaiting(on: boolean): void
  /** The player did something: tapped, moved, or pressed a key. */
  touched(): void
  act(f: (s: GameState) => ActionResult): ActionResult
  hide(): void
  reveal(): void
  /** Another tab took over: stop, and never save again. */
  pauseForOtherTab(): void
  restart(): void
}
const SAVE_EVERY = 10_000
/** Big moments are saved at once, so closing the game cannot undo them. */
const BIG: SimEvent['type'][] = ['laid', 'hatched', 'grown', 'sick', 'died', 'foxOut', 'foxLeft', 'snatched', 'pupBorn', 'dogGrown']
/** A longer gap between frames means the device slept. */
const SLEPT = 5_000
/** After this long without a touch, the birds live in slow time. */
const IDLE_AFTER = 3 * 60_000
/** With the fox out it is sooner, just before its 2 minutes are up: a phone that was put down must not lose a bird. */
const IDLE_WITH_FOX = 110_000

export function createGame(d: GameDeps): Game {
  let last = d.now()
  let savedAt = last
  let touchedAt = last
  let idle = false
  let waiting = false
  let hidden = false
  let lostTurn = false
  let warned = false

  const save = () => {
    if (!game.state || lostTurn) return false
    // While idle, time has only been counted up to the last frame played.
    savedAt = idle ? last : d.now()
    const result = d.store.save(game.state, savedAt)
    if (result === 'saved') d.onSaved?.()
    if (result === 'taken') {
      lostTurn = true
      d.onLostTurn()
    } else if (result === 'failed' && !warned) {
      warned = true
      d.onNotice('This browser is not letting the game save. Your progress will be lost when you close it.')
    }
    return result === 'saved'
  }
  const away = (ms: number) => {
    if (!game.state) return
    const report = applyAway(game.state, ms)
    save()
    if (lostTurn || game.state.over) return
    if (ms >= CONFIG.away.minMsForGrace) d.onAway(report)
    else if (report.hatched.length || report.grown.length || report.stickers.length || report.dogsGrown.length) d.onGlance(report)
  }

  const wake = () => {
    touchedAt = d.now()
    if (!idle) return
    idle = false
    d.onIdle(false)
  }

  const game: Game = {
    state: null,
    start(g, playerName = '') {
      game.state = { ...newGame(g, d.now()), playerName }
      last = touchedAt = d.now()
      save()
    },
    replace(s) {
      if (lostTurn) return false
      const old = game.state
      game.state = s
      last = touchedAt = d.now()
      if (save()) return true
      game.state = old
      return false
    },
    frame() {
      if (idle) return
      const now = d.now()
      if (waiting) {
        last = touchedAt = now
        return
      }
      const gap = now - last
      last = now
      const s = game.state
      if (!s || s.over || hidden || lostTurn || gap <= 0) return
      if (gap > SLEPT) {
        touchedAt = now
        return away(gap)
      }
      const events = advance(s, (gap * (d.speed ?? 1)) / CONFIG.dayMs)
      if (s.over || now - savedAt >= SAVE_EVERY || events.some((e) => BIG.includes(e.type))) save()
      if (events.length) d.onEvents(events)
      if (!s.over && now - touchedAt >= (s.fox.visit ? IDLE_WITH_FOX : IDLE_AFTER)) {
        idle = true
        save()
        d.onIdle(true)
      }
    },
    setWaiting(on) {
      if (on !== waiting) game.frame()
      waiting = on
      last = d.now()
    },
    touched() {
      const wasIdle = idle
      wake()
      if (!wasIdle || hidden || lostTurn) return
      const now = d.now()
      const gap = now - last
      last = now
      away(gap)
    },
    act(f) {
      if (!game.state || lostTurn) return { ok: false, message: 'The game is not running here.' }
      const result = f(game.state)
      if (result.ok) save()
      return result
    },
    hide() {
      if (hidden) return
      game.frame()
      hidden = true
      save()
    },
    reveal() {
      if (!hidden) return
      hidden = false
      wake()
      const now = d.now()
      const gap = now - last
      last = now
      if (!lostTurn) away(gap)
    },
    pauseForOtherTab() {
      if (lostTurn) return
      lostTurn = true
      d.onLostTurn()
    },
    restart() {
      if (lostTurn) return
      d.store.clear()
      game.state = null
    },
  }

  const loaded = d.store.load()
  if (loaded) {
    game.state = loaded.state
    if (loaded.from === 'backup') d.onNotice('Your last save was damaged, so the one before it was loaded.')
    away(last - loaded.savedAt)
  } else if (d.store.unreadable()) d.onNotice('Your saved game was damaged and could not be opened, so you will need to start again.')
  return game
}
