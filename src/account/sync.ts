import type { GameState } from '../sim/types'
import type { Answer, Api, Why } from './api'
import { forOnline, fromOnline } from './online'
import type { Shelf } from './shelf'
import { makeUid } from './words'

/** `asks`: the online game went another way than the one here, and the player has to choose. */
export type Status = 'off' | 'sent' | 'waiting' | 'asks' | 'signedOut'
/** Null is success. */
export type Problem = Why | 'update' | 'broken' | 'noRoom' | 'others' | 'unsent' | null
export interface Seen {
  ok: true
  online: GameState
  /** Nothing was played here that is not online too, so there is nothing to ask. */
  same: boolean
  /** The game here is free, or belongs to this account. One that belongs to another account is never sent. */
  mayUpload: boolean
}
type Look = Seen | { ok: false; why: Exclude<Problem, null> }
export interface Copy {
  kind: 'day' | 'replaced'
  revision: number
  day: number
}
export interface SyncDeps {
  api: Api
  storage: Storage | null
  shelf: Shelf
  now(): number
  /** The game on this phone. `replace` is false when it could not be stored. */
  local: { state(): GameState | null; replace(s: GameState): boolean; clear(): void }
  onChange(): void
}
export type Sync = ReturnType<typeof createSync>

/** What this phone knows of its account. It lies beside the saved game, and is in no save file. */
interface Note {
  nick: string
  /** Tells this account from a later one with the same nickname. */
  uid: string
  /** The key of this phone, or null once another phone has taken over. */
  phone: string | null
  /** Of the game that was last sent or fetched. */
  revision: number
  /** Something was played that has not been sent. */
  dirty: boolean
  /** How often the game here was replaced by another one since the last sending. */
  replaced: number
  asks: boolean
  /** The mark of a sending of which no answer came. It may have arrived. */
  pending: string | null
  /** A rescue code was made, and nobody has said yet that it was kept. */
  codeOpen: boolean
}
export const ACCOUNT_KEY = 'bird-care.account'
/** The nickname for which a rescue code went out and no answer came: that code may never have been seen. */
const OPEN_KEY = `${ACCOUNT_KEY}.open`
const EVERY = 5 * 60_000
const AGAIN = [1, 2, 4, 8, 15, 30, 60].map((m) => m * 60_000)

/** Keeps the online game in step with the one here. The game here always comes first: nothing changes it unless the player chooses. */
export function createSync({ api, storage, shelf, now, local, onChange }: SyncDeps) {
  /** Something was played, and there was not even room to note it. */
  let missed = false
  /** Read each time, as another tab may have changed it. */
  const read = (): Note | null => {
    try {
      const x = JSON.parse(storage?.getItem(ACCOUNT_KEY) ?? 'null')
      return typeof x?.nick === 'string' && typeof x.uid === 'string' && typeof x.codeOpen === 'boolean' && (x.phone === null || typeof x.phone === 'string') && Number.isInteger(x.revision) && Number.isInteger(x.replaced) && [x.dirty, x.asks].every((b) => typeof b === 'boolean') && (x.pending === null || typeof x.pending === 'string') ? { ...x, dirty: x.dirty || missed } : null
    } catch {
      return null
    }
  }
  const write = (note: Note | null): boolean => {
    try {
      if (note) storage!.setItem(ACCOUNT_KEY, JSON.stringify(note))
      else storage?.removeItem(ACCOUNT_KEY)
      missed = false
      onChange()
      return true
    } catch {
      return false
    }
  }
  const change = (more: Partial<Note>) => {
    const note = read()
    return !!note && write({ ...note, ...more })
  }
  /** Before anything is changed on the server, it is made sure that this phone can remember it. */
  const canWrite = () => {
    try {
      storage!.setItem(`${ACCOUNT_KEY}.try`, 'x'.repeat(400))
      storage!.removeItem(`${ACCOUNT_KEY}.try`)
      return true
    } catch {
      return false
    }
  }
  const remember = (nick: string | null) => {
    try {
      if (nick) storage?.setItem(OPEN_KEY, nick)
      else storage?.removeItem(OPEN_KEY)
    } catch {
      // Then it is only not offered again.
    }
  }
  const wasOpen = (nick: string) => {
    try {
      return storage?.getItem(OPEN_KEY) === nick
    } catch {
      return false
    }
  }
  const unsent = (n: Note) => n.dirty || n.pending !== null || n.replaced > 0

  /** The game here cannot be kept online, however often it is sent. */
  let refused = false
  let sentAt = now()
  let failures = 0
  let triedAt = 0
  let big = false
  let busy: Promise<void> | null = null

  /** Another phone took over, or the account is gone. The game stays here. */
  const signedOut = (note: Note) => write({ ...note, phone: null, dirty: unsent(note), pending: null })

  async function sendNow(leaving: boolean): Promise<void> {
    const note = read()
    const state = local.state()
    if (!note?.phone || note.asks || !unsent(note) || !state) return
    const text = forOnline(state)
    refused = !text
    if (!text) return
    // What an earlier sending took along is not known, so after it everything is sent once more.
    const again = note.pending !== null
    const mark = note.pending ?? makeUid()
    big = false
    triedAt = now()
    if (!write({ ...note, pending: mark, dirty: again })) return
    const answer = await api('save', { revision: note.revision, mark, state: text, replaces: note.replaced > 0 }, { phone: note.phone, leaving })
    const then = read()
    // Signed out, or somebody else signed in, or another tab has sent more, while the answer was on its way.
    if (!then || then.phone !== note.phone || then.pending !== mark) return
    if (answer.ok) {
      failures = 0
      sentAt = now()
      write({ ...then, revision: answer.revision as number, pending: null, replaced: again || then.replaced !== note.replaced ? then.replaced : 0 })
      if (again) await sendNow(leaving)
    } else if (answer.why === 'signedOut') signedOut(then)
    else if (answer.why === 'newer') write({ ...then, asks: true, dirty: true, pending: null })
    else {
      refused = answer.why === 'tooBig' || answer.why === 'bad'
      failures++
    }
  }
  const send = (leaving = false): Promise<void> => (busy ??= sendNow(leaving).finally(() => (busy = null)))

  /** Puts the game here aside. False when the phone has no room. */
  const setAside = (why: string, note: Note | null, without?: string) => {
    const mine = local.state()
    // Only a phone that is signed in knows that what it sent is still there.
    return !mine || shelf.put(mine, why, note?.nick ?? null, { spare: !!note?.phone && !note.asks && !unsent(note), without })
  }
  /** The name typed on this phone stays, unless another child's game was here. */
  const named = (s: GameState, keep: boolean): GameState => ({ ...s, playerName: keep ? (local.state()?.playerName ?? '') : '' })
  const opened = (a: Extract<Answer, { ok: true }>) => fromOnline(String(a.state))
  /** A nickname can be deleted and made again by somebody else, so it proves nothing. */
  const mayUpload = (note: Note | null, uid: unknown) => !note || note.uid === uid
  const fresh = (nick: string, a: Extract<Answer, { ok: true }>, more: Partial<Note> = {}): Note => ({ nick, uid: String(a.uid), phone: String(a.phone), revision: a.revision as number, dirty: false, replaced: 0, asks: false, pending: null, codeOpen: wasOpen(nick), ...more })
  const why = (a: Answer): Problem => (a.ok ? null : a.why)

  const sync = {
    status(): Status {
      const n = read()
      return !n ? 'off' : !n.phone ? 'signedOut' : n.asks ? 'asks' : unsent(n) ? 'waiting' : 'sent'
    },
    nick: () => read()?.nick ?? null,
    /** A rescue code was made and perhaps never seen. */
    codeOpen: () => !!read()?.codeOpen,
    codeKept() {
      remember(null)
      change({ codeOpen: false })
    },
    refused: () => refused,

    // --- The game goes on
    /** Something was saved here. `isBig` is worth sending at once. */
    changed(isBig = false) {
      const n = read()
      if (!n) return
      big ||= isBig
      if ((!n.dirty || missed) && !write({ ...n, dirty: true })) missed = true
    },
    /** Call it before another game takes the place of the one here: started over, or loaded from a file. The one here is put aside, as perhaps not all of it is online. Gives a way to take that back. */
    replaced(why: string): () => void {
      const n = read()
      const before = shelf.snapshot()
      const mine = local.state()
      // The player gave it up, so it may be the first to go.
      if (mine && !mine.over && mine.day >= 1) shelf.put(mine, why, n?.nick ?? null, { spare: true })
      if (n) write({ ...n, dirty: true, replaced: n.replaced + 1 })
      return () => {
        shelf.restore(before)
        if (n) write(n)
      }
    },
    /** Call it every now and then. */
    async tick() {
      // A clock that was put back must not hold it up.
      sentAt = Math.min(sentAt, now())
      triedAt = Math.min(triedAt, now())
      const due = failures ? triedAt + AGAIN[Math.min(failures, AGAIN.length) - 1] : big ? 0 : sentAt + EVERY
      if (now() >= due) await send()
    },
    /** The internet is back. */
    async back() {
      failures = 0
      await send()
    },
    leaving: () => send(true),
    /** At the start of the game: sends what was left, and hears whether another phone has taken over. */
    async start() {
      const n = read()
      if (!n?.phone || n.asks) return
      if (unsent(n)) return send()
      const a = await api('see', {}, { phone: n.phone })
      const then = read()
      if (!a.ok && a.why === 'signedOut' && then?.phone === n.phone) signedOut(then)
    },

    // --- Accounts. `key` and `code` are what makeKey makes.
    /** Whether accounts can be made from here. Asked first, so that nobody fills in everything in vain. */
    here: async (): Promise<Problem> => why(await api('here', {})),
    /** `uid` is made by chance for this account, and the same when it is tried again. */
    async create(nick: string, key: string, code: string, uid: string): Promise<Problem> {
      const note = read()
      const state = local.state()
      if (!mayUpload(note, uid)) return 'others'
      const text = state && forOnline(state)
      if (!text) return 'broken'
      if (!canWrite()) return 'noRoom'
      remember(nick)
      const a = await api('create', { nick, key, code, agreed: true, state: text, mark: makeUid(), uid })
      if (!a.ok) {
        if (a.why !== 'offline') remember(null)
        if (a.why !== 'taken') return a.why
        // Perhaps it was made just now by this very phone, and only the answer was lost. Then the code is the right one too.
        const seen = await api('signin', { nick, key, take: false })
        if (!seen.ok) return seen.why === 'wrong' ? 'taken' : seen.why
        if (seen.uid !== uid) return 'taken'
        remember(nick)
        const mine = await api('signin', { nick, key, take: true })
        if (!mine.ok) return mine.why
        write(fresh(nick, mine, { dirty: true, codeOpen: true }))
        return null
      }
      write(fresh(nick, a, { codeOpen: true }))
      sentAt = now()
      return null
    },
    /** Looks at the online game. Nobody is signed in or out by it. */
    async look(nick: string, key: string): Promise<Look> {
      const a = await api('signin', { nick, key, take: false })
      if (!a.ok) return a
      const game = opened(a)
      if (!game.ok) return game
      const note = read()
      return { ok: true, online: game.state, same: !local.state() || (!!note && note.uid === a.uid && !unsent(note)), mayUpload: mayUpload(note, a.uid) }
    },
    /** Signs this phone in, and any other out. The game that was not chosen is put aside. */
    async take(nick: string, key: string, which: 'here' | 'online'): Promise<Problem> {
      const note = read()
      if (!canWrite()) return 'noRoom'
      if (which === 'here') {
        const seen = await api('signin', { nick, key, take: false })
        if (!seen.ok) return seen.why
        if (!mayUpload(note, seen.uid)) return 'others'
      }
      const before = shelf.snapshot()
      if (which === 'online' && !setAside('You chose the online game', note)) return 'noRoom'
      const a = await api('signin', { nick, key, take: true })
      if (!a.ok) {
        shelf.restore(before)
        return a.why
      }
      const own = mayUpload(note, a.uid)
      const next = fresh(nick, a, { codeOpen: wasOpen(nick) || (own && !!note?.codeOpen) })
      failures = 0
      sentAt = now()
      if (which === 'here' && local.state()) {
        write({ ...next, dirty: true, replaced: 1 })
        await send()
        return null
      }
      // The note first: with that of the former account the new game could go to the wrong place.
      const game = opened(a)
      const state = game.ok && named(game.state, own)
      write({ ...next, asks: true, dirty: true })
      if (!own) local.clear()
      if (!state || !local.replace(state)) return game.ok ? 'noRoom' : game.why
      write(next)
      return null
    },
    /** Sends what is left, and makes the phone ready for somebody else. */
    async signOut(): Promise<Problem> {
      const n = read()
      if (!n) return null
      /** Another phone took over, or the account is gone. Then nothing here is known to be online. */
      let gone = !n.phone
      if (n.phone) {
        await send()
        const then = read()
        if (then?.phone && unsent(then)) return 'unsent'
        if (then?.phone) {
          const a = await api('signout', {}, { phone: then.phone })
          if (!a.ok && a.why !== 'signedOut') return a.why
          gone = !a.ok
        } else gone = true
      }
      const now = read()
      const left = now && { ...now, phone: gone ? null : now.phone }
      if (!setAside('You signed out', left) && (!left?.phone || unsent(left))) return 'noRoom'
      local.clear()
      write(null)
      return null
    },
    /** The game here is played on without the account. */
    goAlone: () => void write(null),
    async rescue(nick: string, code: string, newKey: string, newCode: string): Promise<Problem> {
      if (!canWrite()) return 'noRoom'
      remember(nick)
      const a = await api('rescue', { nick, code, newKey, newCode })
      if (!a.ok) {
        if (a.why !== 'offline') remember(null)
        return a.why
      }
      // Signed in with it. Which game to go on with is asked next, so the one here is not touched.
      const n = read()
      const own = mayUpload(n, a.uid)
      // No room for the game that is here: then only the password is changed, and nobody is signed in.
      if (!own && !setAside('You signed in to another account', n)) return null
      if (own && n && local.state() && !unsent(n) && n.revision === a.revision) {
        write(fresh(nick, a, { codeOpen: true }))
        return null
      }
      write(fresh(nick, a, { asks: true, dirty: true, codeOpen: true }))
      if (!own) local.clear()
      return null
    },
    async newPassword(key: string, newKey: string): Promise<Problem> {
      return why(await api('password', { key, newKey }, { phone: read()?.phone ?? '' }))
    },
    async newCode(key: string, newCode: string): Promise<Problem> {
      const was = !!read()?.codeOpen
      // Without an answer nobody knows which code is the right one.
      change({ codeOpen: true })
      const a = await api('code', { key, newCode }, { phone: read()?.phone ?? '' })
      if (!a.ok && a.why !== 'offline') change({ codeOpen: was })
      return why(a)
    },
    /** Deletes the account and all that is online. The game here stays. */
    async remove(key: string): Promise<Problem> {
      const n = read()
      const a = await api('delete', { key }, { phone: n?.phone ?? '' })
      if (a.ok) {
        if (n) shelf.free(n.nick)
        write(null)
      }
      return why(a)
    },
    /** All that is stored online, for showing it. */
    see: () => api('see', {}, { phone: read()?.phone ?? '' }),

    // --- Which game
    /** The online game, when the two went different ways. */
    async compare(): Promise<Look> {
      const n = read()
      const a = await api('load', {}, { phone: n?.phone ?? '' })
      if (!a.ok) {
        const then = read()
        if (a.why === 'signedOut' && then && then.phone === n?.phone) signedOut(then)
        return a
      }
      const game = opened(a)
      return game.ok ? { ok: true, online: game.state, same: !local.state(), mayUpload: true } : game
    },
    async choose(which: 'here' | 'online'): Promise<Problem> {
      const n = read()
      const a = await api('load', {}, { phone: n?.phone ?? '' })
      const then = read()
      if (!then || then.phone !== n?.phone) return 'signedOut'
      if (!a.ok) {
        if (a.why === 'signedOut') signedOut(then)
        return a.why
      }
      const next = { ...then, revision: a.revision as number, asks: false, pending: null }
      if (which === 'here' && local.state()) {
        write({ ...next, dirty: true, replaced: then.replaced + 1 })
        await send()
        return null
      }
      const game = opened(a)
      if (!game.ok) return game.why
      if (!setAside('You chose the online game', then)) return 'noRoom'
      if (!local.replace(named(game.state, true))) return 'noRoom'
      write({ ...next, dirty: false, replaced: 0 })
      return null
    },
    /** Earlier games that are kept online, or null without an answer. */
    async copies(): Promise<Copy[] | null> {
      const a = await sync.see()
      return a.ok ? (a.copies as { kind: string }[]).filter((c): c is Copy => c.kind !== 'now') : null
    },
    async bringBack({ kind, revision }: Copy): Promise<Problem> {
      const a = await api('copy', { kind, revision }, { phone: read()?.phone ?? '' })
      if (!a.ok) return a.why
      const game = opened(a)
      if (!game.ok) return game.why
      return swap(game.state)
    },
    /** All that is online of this account, for saving it to a file. Null without an answer. */
    async everything(): Promise<object | null> {
      const phone = read()?.phone ?? ''
      const [see, now] = [await api('see', {}, { phone }), await api('load', {}, { phone })]
      if (!see.ok || !now.ok) return null
      const copies = []
      for (const c of see.copies as { kind: string; revision: number; day: number }[]) {
        if (c.kind === 'now') continue
        const a = await api('copy', { kind: c.kind, revision: c.revision }, { phone })
        if (!a.ok) return null
        copies.push({ kind: c.kind, day: c.day, game: JSON.parse(String(a.state)) })
      }
      const { ok: _, copies: __, ...account } = see
      return { account, game: JSON.parse(String(now.state)), copies }
    },
    /** Takes a game back that was put aside on this phone. While somebody is signed in, one of another account stays where it is. */
    fromShelf(id: string): Problem {
      const entry = shelf.list().find((x) => x.id === id)
      const state = shelf.read(id)
      if (!entry || !state) return 'broken'
      const n = read()
      if (n && entry.nick && entry.nick !== n.nick) return 'others'
      return swap(state, id)
    },
  }
  function swap(state: GameState, without?: string): Problem {
    const before = shelf.snapshot()
    const n = read()
    if (!setAside('You brought back another game', n, without)) return 'noRoom'
    // Marked first, so that the former game is kept online whatever comes next.
    if ((n && !write({ ...n, dirty: true, replaced: n.replaced + 1 })) || !local.replace(named(state, true))) {
      shelf.restore(before)
      if (n) write(n)
      return 'noRoom'
    }
    big = true
    return null
  }

  // The game here is gone, though nobody started over: the online one must not be overwritten by a new one.
  const first = read()
  if (first?.phone && !first.asks && !first.replaced && !local.state()) change({ asks: true, dirty: true })
  return sync
}
