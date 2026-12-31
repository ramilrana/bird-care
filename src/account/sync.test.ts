import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import server from '../../server/accounts.js'
import { makeD1 } from '../../server/d1-for-tests'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import type { Answer, Api } from './api'
import { createShelf } from './shelf'
import { ACCOUNT_KEY, createSync } from './sync'

const PAGE = 'https://birds.example'
const [PASS, CODE, NEW, NEWCODE] = ['a', 'b', 'c', 'd'].map((c) => c.repeat(64))
const OTHERPASS = 'f'.repeat(64)
const [U1, U2] = ['1', '2'].map((c) => c.repeat(32))
const MIN = 60_000
class Disk {
  data = new Map<string, string>()
  full = false
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => {
    if (this.full) throw new Error('full')
    this.data.set(k, v)
  }
  removeItem = (k: string) => void this.data.delete(k)
}
let env: { DB: ReturnType<typeof makeD1>; PEPPER: string; PAGE: string }
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T10:00:00Z') })
  env = { DB: makeD1(), PEPPER: 'e'.repeat(64), PAGE }
})
afterEach(() => vi.useRealTimers())
const later = (ms: number) => vi.setSystemTime(Date.now() + ms)
const game = (coins: number, day = 5): GameState => ({ ...newGame('girl', 5), coins, day })

/** `good`: all arrives. `none`: nothing does. `deaf`: it arrives, but the answer is lost. */
type Line = 'good' | 'none' | 'deaf'
function makePhone(first: GameState | null = game(500)) {
  const disk = new Disk()
  const phone = {
    disk,
    line: 'good' as Line,
    state: first,
    calls: [] as string[],
    open: () => {
      const api: Api = async (name, body, options = {}) => {
        phone.calls.push(name)
        if (phone.line === 'none') return { ok: false, why: 'offline' }
        const request = new Request(`https://accounts.example/v1/${name}`, { method: 'POST', body: JSON.stringify(body), headers: { origin: PAGE, ...(options.phone ? { authorization: `Bearer ${options.phone}` } : {}) } })
        Object.defineProperty(request, 'cf', { value: { country: 'PH' } })
        const answer = (await (await server.fetch(request, env)).json()) as Answer
        return phone.line === 'deaf' ? { ok: false, why: 'offline' } : answer
      }
      const shelf = createShelf(disk as unknown as Storage, () => Date.now())
      const sync = createSync({ api, storage: disk as unknown as Storage, shelf, now: () => Date.now(), local: { state: () => phone.state, replace: (s) => ((phone.state = s), true), clear: () => void (phone.state = null) }, onChange: () => {} })
      return Object.assign(phone, { sync, shelf })
    },
    play: (coins: number) => {
      phone.state = { ...phone.state!, coins, day: phone.state!.day + 0.01 }
      phone.sync.changed()
    },
    sync: null as unknown as ReturnType<typeof createSync>,
    shelf: null as unknown as ReturnType<typeof createShelf>,
  }
  return phone.open()
}
const online = () => {
  const row = env.DB.rows('games').find((g) => g.kind === 'now')
  return row ? (JSON.parse(row.text as string) as GameState).coins : null
}
const signUp = async (p = makePhone()) => {
  expect(await p.sync.create('bird', PASS, CODE, U1)).toBeNull()
  return p
}
/** Signs a second phone in, and takes the online game or its own. */
const signIn = async (p: ReturnType<typeof makePhone>, which: 'here' | 'online', key = PASS) => {
  const seen = await p.sync.look('bird', key)
  if (!seen.ok) return seen.why
  return p.sync.take('bird', key, which)
}

test('without an account nothing is ever sent', async () => {
  const p = makePhone()
  p.play(1)
  later(60 * MIN)
  await p.sync.tick()
  await p.sync.leaving()
  expect(p.sync.status()).toBe('off')
  expect(p.calls).toEqual([])
})
test('with one, the game follows every five minutes, at once for big things, and when leaving', async () => {
  const p = await signUp()
  expect(online()).toBe(500)
  expect(p.sync.status()).toBe('sent')
  p.play(510)
  expect(p.sync.status()).toBe('waiting')
  await p.sync.tick()
  expect(online()).toBe(500)
  later(5 * MIN)
  await p.sync.tick()
  expect(online()).toBe(510)
  expect(p.sync.status()).toBe('sent')
  p.play(900)
  p.sync.changed(true)
  await p.sync.tick()
  expect(online()).toBe(900)
  p.play(950)
  await p.sync.leaving()
  expect(online()).toBe(950)
  // Nothing new, nothing sent.
  const { length } = p.calls
  later(60 * MIN)
  await p.sync.tick()
  expect(p.calls).toHaveLength(length)
})
test('without internet it waits, longer each time, and goes at once when the internet is back', async () => {
  const p = await signUp()
  p.line = 'none'
  p.play(600)
  p.calls.length = 0
  for (let i = 0; i < 180; i++) {
    later(MIN)
    await p.sync.tick()
  }
  expect(p.calls.length).toBeGreaterThan(4)
  expect(p.calls.length).toBeLessThan(12)
  expect(p.sync.status()).toBe('waiting')
  p.line = 'good'
  await p.sync.back()
  expect(online()).toBe(600)
})
test('closing the page loses nothing: what waits is sent at the next start', async () => {
  const p = await signUp()
  p.line = 'none'
  p.play(777)
  await p.sync.leaving()
  p.line = 'good'
  p.open()
  expect(p.sync.status()).toBe('waiting')
  await p.sync.start()
  expect(online()).toBe(777)
})
test('an answer that was lost is not taken for somebody else’s game', async () => {
  const p = await signUp()
  p.line = 'deaf'
  p.play(600)
  await p.sync.leaving()
  expect(online()).toBe(600)
  p.line = 'good'
  p.play(650)
  p.open()
  await p.sync.start()
  later(5 * MIN)
  await p.sync.tick()
  expect(online()).toBe(650)
  expect(p.sync.status()).toBe('sent')
})
test('moving over: the new phone has the game, and the old one hears of it', async () => {
  const old = await signUp()
  old.play(600)
  await old.sync.leaving()
  const fresh = makePhone(null)
  const seen = await fresh.sync.look('bird', PASS)
  expect(seen).toMatchObject({ ok: true, online: { coins: 600 } })
  // Until it is taken, the old one stays signed in.
  old.play(610)
  await old.sync.leaving()
  expect(old.sync.status()).toBe('sent')
  expect(await fresh.sync.take('bird', PASS, 'online')).toBeNull()
  expect(fresh.state!.coins).toBe(610)
  old.play(620)
  await old.sync.leaving()
  expect(old.sync.status()).toBe('signedOut')
  // Its game stays with it.
  expect(old.state!.coins).toBe(620)
  expect(online()).toBe(610)
})
test('a phone with a game of its own keeps the one that was not chosen on its shelf', async () => {
  await signUp()
  const other = makePhone(game(9000, 40))
  expect(await signIn(other, 'online')).toBeNull()
  expect(other.state!.coins).toBe(500)
  expect(other.shelf.list().map((x) => x.coins)).toEqual([9000])
  const third = makePhone(game(7000, 30))
  expect(await signIn(third, 'here')).toBeNull()
  expect(third.state!.coins).toBe(7000)
  expect(online()).toBe(7000)
  // The one that was online is kept there.
  expect(env.DB.rows('games').filter((g) => g.kind === 'replaced').map((g) => JSON.parse(g.text as string).coins)).toEqual([500])
})
test('with no room for the shelf, nothing is taken over', async () => {
  await signUp()
  const other = makePhone(game(9000, 40))
  other.disk.full = true
  expect(await signIn(other, 'online')).toBe('noRoom')
  expect(other.state!.coins).toBe(9000)
  expect(other.sync.status()).toBe('off')
})
test('both were played, one without internet: whoever comes back is asked, and either answer loses nothing', async () => {
  for (const which of ['here', 'online'] as const) {
    env.DB = makeD1()
    const a = await signUp(makePhone())
    a.line = 'none'
    a.play(1111)
    const b = makePhone(null)
    await signIn(b, 'online')
    b.play(2222)
    await b.sync.leaving()
    a.line = 'good'
    await a.sync.back()
    expect(a.sync.status()).toBe('signedOut')
    expect(a.sync.nick()).toBe('bird')
    const seen = await a.sync.look('bird', PASS)
    expect(seen).toMatchObject({ ok: true, same: false, online: { coins: 2222 } })
    expect(await a.sync.take('bird', PASS, which)).toBeNull()
    expect(a.state!.coins).toBe(which === 'here' ? 1111 : 2222)
    const kept = [...a.shelf.list().map((x) => x.coins), ...env.DB.rows('games').map((g) => JSON.parse(g.text as string).coins)]
    expect(kept).toEqual(expect.arrayContaining(which === 'here' ? [1111, 2222] : [1111, 2222]))
  }
})
test('coming back to a phone where nothing was played since asks nothing', async () => {
  const a = await signUp()
  const b = makePhone(null)
  await signIn(b, 'online')
  b.play(2222)
  await b.sync.leaving()
  await a.sync.start()
  expect(a.sync.status()).toBe('signedOut')
  expect(await a.sync.look('bird', PASS)).toMatchObject({ ok: true, same: true })
})
test('a phone with an older version of the game does not sign the other out', async () => {
  const a = await signUp()
  env.DB.prepare("UPDATE games SET text = replace(text, '\"version\":10', '\"version\":11')").bind().now()
  const b = makePhone(null)
  expect(await b.sync.look('bird', PASS)).toEqual({ ok: false, why: 'update' })
  a.play(1)
  await a.sync.leaving()
  expect(a.sync.status()).toBe('sent')
})
test('starting over, or a loaded file, keeps the former game online as a copy', async () => {
  const p = await signUp()
  p.play(5000)
  await p.sync.leaving()
  p.sync.replaced('You started over')
  p.state = null
  p.open()
  await p.sync.start()
  expect(online()).toBe(5000)
  p.state = game(500, 0)
  p.sync.changed()
  await p.sync.leaving()
  expect(online()).toBe(500)
  const copies = await p.sync.copies()
  expect(copies).toMatchObject([{ kind: 'replaced' }])
  // And it can come back.
  expect(await p.sync.bringBack(copies![0])).toBeNull()
  expect(p.state!.coins).toBe(5000)
  expect(p.shelf.list().map((x) => x.coins)).toEqual([500, 5000])
  await p.sync.leaving()
  expect(online()).toBe(5000)
})
test('when the game on the phone is lost, the online one is offered, never overwritten', async () => {
  const p = await signUp()
  p.play(3000)
  await p.sync.leaving()
  p.state = null
  p.open()
  expect(p.sync.status()).toBe('asks')
  expect(await p.sync.compare()).toMatchObject({ ok: true, online: { coins: 3000 } })
  // A new game was begun in between.
  p.state = game(500, 0)
  p.sync.changed(true)
  await p.sync.tick()
  await p.sync.leaving()
  expect(online()).toBe(3000)
  expect(await p.sync.choose('online')).toBeNull()
  expect(p.state!.coins).toBe(3000)
  expect(p.sync.status()).toBe('sent')
})
test('two children on one phone: a game is never sent to the account of another', async () => {
  const p = await signUp()
  p.play(4000)
  expect(await p.sync.signOut()).toBeNull()
  expect(online()).toBe(4000)
  expect(p.state).toBeNull()
  expect(p.sync.status()).toBe('off')
  const [mine] = p.shelf.list()
  expect(mine).toMatchObject({ nick: 'bird', coins: 4000 })
  p.state = game(20, 2)
  expect(await p.sync.create('sister', NEW, NEWCODE, U2)).toBeNull()
  // The game of the first child cannot go into the second account.
  expect(p.sync.fromShelf(mine.id)).toBe('others')
  await p.sync.signOut()
  const s = p.shelf.list().find((x) => x.nick === 'sister')!
  expect(s.coins).toBe(20)
  expect(await signIn(p, 'online')).toBeNull()
  expect(p.state!.coins).toBe(4000)
})
test('a phone that was signed out by another keeps its game for its own account only', async () => {
  const p = await signUp()
  await signIn(makePhone(null), 'online')
  p.play(4000)
  await p.sync.leaving()
  expect(p.sync.status()).toBe('signedOut')
  const other = makePhone(game(1))
  await other.sync.create('sister', NEW, NEWCODE, U2)
  const seen = await p.sync.look('sister', NEW)
  expect(seen).toMatchObject({ ok: true, mayUpload: false })
  expect(await p.sync.take('sister', NEW, 'here')).toBe('others')
  expect(await p.sync.take('sister', NEW, 'online')).toBeNull()
  expect(p.shelf.list()).toMatchObject([{ nick: 'bird', coins: 4000 }])
})
test('signing out needs the internet, so that nothing is left behind', async () => {
  const p = await signUp()
  p.play(4000)
  p.line = 'none'
  expect(await p.sync.signOut()).toBe('unsent')
  expect(p.state!.coins).toBe(4000)
  expect(p.sync.status()).toBe('waiting')
})
test('playing on without the account keeps the game, and the account', async () => {
  const p = await signUp()
  await signIn(makePhone(null), 'online')
  p.play(4000)
  await p.sync.leaving()
  p.sync.goAlone()
  expect(p.sync.status()).toBe('off')
  expect(p.state!.coins).toBe(4000)
  expect(online()).toBe(500)
})
test('a forgotten password, a new one, and deleting', async () => {
  const p = await signUp()
  expect(await p.sync.rescue('bird', CODE, NEW, NEWCODE)).toBeNull()
  expect(await signIn(p, 'online')).toBe('wrong')
  expect(await signIn(p, 'online', NEW)).toBeNull()
  expect(await p.sync.newPassword(PASS, NEW)).toBe('wrong')
  expect(await p.sync.newPassword(NEW, PASS)).toBeNull()
  expect(await p.sync.newCode(PASS, CODE)).toBeNull()
  expect(await p.sync.remove(NEW)).toBe('wrong')
  p.play(888)
  expect(await p.sync.remove(PASS)).toBeNull()
  expect(env.DB.rows('accounts')).toEqual([])
  expect(p.state!.coins).toBe(888)
  expect(p.sync.status()).toBe('off')
})
test('a changed or broken note about the account is no trouble', () => {
  for (const text of ['{oops', '5', 'null', '{"nick":5}', '{"nick":"bird","phone":7}']) {
    const p = makePhone()
    p.disk.data.set(ACCOUNT_KEY, text)
    p.open()
    expect(p.sync.status(), text).toBe('off')
  }
})
test('two sendings never run at once', async () => {
  const p = await signUp()
  p.play(1000)
  await Promise.all([p.sync.leaving(), p.sync.leaving(), p.sync.back(), p.sync.tick()])
  expect(p.sync.status()).toBe('sent')
  expect(online()).toBe(1000)
  expect(env.DB.rows('accounts')[0].revision).toBe(2)
})
test('two phones, a poor line and closed pages, for a long time: no game that was played is lost', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    env.DB = makeD1()
    let n = seed * 7919
    const chance = () => ((n = (n * 48271) % 2147483647), n / 2147483647)
    const a = await signUp()
    const b = makePhone(null)
    await signIn(b, 'online')
    let coins = 1000
    /** The furthest each phone got since it last was given another game. */
    const played = new Map([[a, 500], [b, 500]])
    for (let i = 0; i < 120; i++) {
      const p = chance() < 0.5 ? a : b
      later(chance() * 8 * MIN)
      p.line = chance() < 0.6 ? 'good' : chance() < 0.5 ? 'none' : 'deaf'
      const what = chance()
      const before = p.state!.coins
      let same = false
      if (what < 0.45) {
        p.play(++coins)
        played.set(p, coins)
        await p.sync.tick()
      } else if (what < 0.6) await p.sync.leaving()
      else if (what < 0.75) {
        p.open()
        await p.sync.start()
      } else if (what < 0.85) await p.sync.back()
      else {
        const seen = await p.sync.look('bird', PASS)
        same = seen.ok && seen.same
        if (seen.ok) await p.sync.take('bird', PASS, seen.same || chance() < 0.5 ? 'online' : 'here')
        else if (p.sync.status() === 'asks') await p.sync.choose(chance() < 0.5 ? 'here' : 'online')
      }
      // A game only changes by playing, or because the child chose the other one, and then it is somewhere.
      if (p.state!.coins !== before && p.state!.coins !== played.get(p)) {
        // All that was here had been sent, and the other phone went on from there.
        if (same) {
          played.set(p, p.state!.coins)
          continue
        }
        const kept = new Set([...p.shelf.list().map((x) => x.coins), ...env.DB.rows('games').map((g) => JSON.parse(g.text as string).coins)])
        expect(kept.has(before), `seed ${seed}, step ${i}: ${before} is gone`).toBe(true)
        played.set(p, p.state!.coins)
      }
    }
    // In the end, with a good line, one phone is signed in and what it has is online.
    a.line = b.line = 'good'
    await signIn(a, 'here')
    a.play(++coins)
    await a.sync.leaving()
    expect(online()).toBe(coins)
  }
}, 30_000)
test('a phone whose memory was copied from another never writes over the newer game', async () => {
  const p = await signUp()
  const twin = makePhone()
  // Such as a phone set up from a backup: it has the very same key.
  for (const [k, v] of p.disk.data) twin.disk.data.set(k, v)
  twin.open()
  p.play(8000)
  await p.sync.leaving()
  twin.play(600)
  await twin.sync.leaving()
  expect(twin.sync.status()).toBe('asks')
  expect(online()).toBe(8000)
  // It does not try again and again, nor by itself.
  twin.play(601)
  later(60 * MIN)
  await twin.sync.tick()
  await twin.sync.back()
  expect(online()).toBe(8000)
  expect(await twin.sync.compare()).toMatchObject({ ok: true, same: false, online: { coins: 8000 } })
  expect(await twin.sync.choose('here')).toBeNull()
  expect(online()).toBe(601)
  expect(env.DB.rows('games').filter((g) => g.kind === 'replaced').map((g) => JSON.parse(g.text as string).coins)).toEqual([8000])
})

// --- What the review found
const coinsOf = (p: ReturnType<typeof makePhone>) => p.shelf.list().map((x) => x.coins)
test('when the account was deleted elsewhere, the game here is kept, whoever signs in next', async () => {
  const a = await signUp()
  a.play(4000)
  await a.sync.leaving()
  const b = makePhone(null)
  await signIn(b, 'online')
  expect(await b.sync.remove(PASS)).toBeNull()
  await a.sync.start()
  expect(a.sync.status()).toBe('signedOut')
  await makePhone(game(1)).sync.create('sister', NEW, NEWCODE, U2)
  expect(await a.sync.take('sister', NEW, 'online')).toBeNull()
  expect(a.state!.coins).toBe(1)
  expect(coinsOf(a)).toEqual([4000])
})
test('the same nickname made again by somebody else is not the same account', async () => {
  const a = await signUp()
  a.play(4000)
  await a.sync.leaving()
  const b = makePhone(null)
  await signIn(b, 'online')
  await b.sync.remove(PASS)
  await a.sync.start()
  expect(await makePhone(game(7)).sync.create('bird', PASS, CODE, U2)).toBeNull()
  expect(await a.sync.look('bird', PASS)).toMatchObject({ ok: true, same: false, mayUpload: false })
  expect(await a.sync.take('bird', PASS, 'here')).toBe('others')
  expect(online()).toBe(7)
})
test('an account whose answer was lost is made only once, and its rescue code works', async () => {
  const p = makePhone()
  p.line = 'deaf'
  expect(await p.sync.create('bird', PASS, CODE, U1)).toBe('offline')
  p.line = 'good'
  p.play(600)
  expect(await p.sync.create('bird', PASS, CODE, U1)).toBeNull()
  expect(p.sync.codeOpen()).toBe(true)
  await p.sync.leaving()
  expect(online()).toBe(600)
  expect(await makePhone(null).sync.rescue('bird', CODE, NEW, NEWCODE)).toBeNull()
})
test('left after a lost answer: at signing in, a new rescue code is offered', async () => {
  const p = makePhone()
  p.line = 'deaf'
  await p.sync.create('bird', PASS, CODE, U1)
  p.line = 'good'
  p.open()
  expect(await signIn(p, 'here')).toBeNull()
  expect(p.sync.codeOpen()).toBe(true)
  p.sync.codeKept()
  expect(p.sync.codeOpen()).toBe(false)
  p.open()
  expect(p.sync.codeOpen()).toBe(false)
})
test('making an account that is there already never replaces its game', async () => {
  const a = await signUp()
  a.play(8000)
  await a.sync.leaving()
  const b = makePhone(game(20, 0.5))
  expect(await b.sync.create('bird', PASS, NEWCODE, U2)).toBe('taken')
  expect(online()).toBe(8000)
  expect(b.sync.status()).toBe('off')
  a.play(8001)
  await a.sync.leaving()
  expect(a.sync.status()).toBe('sent')
})
test('a rescue signs this phone in, also when the answer came only the second time', async () => {
  await signUp()
  const p = makePhone(game(9, 3))
  p.line = 'deaf'
  expect(await p.sync.rescue('bird', CODE, NEW, NEWCODE)).toBe('offline')
  p.line = 'good'
  expect(await p.sync.rescue('bird', CODE, NEW, NEWCODE)).toBeNull()
  expect(p.sync.status()).toBe('asks')
  expect(p.state!.coins).toBe(9)
  expect(online()).toBe(500)
  expect(await p.sync.choose('online')).toBeNull()
  expect(p.state!.coins).toBe(500)
  expect(coinsOf(p)).toEqual([9])
})
test('a rescue on the phone that has the same game asks nothing', async () => {
  const p = await signUp()
  expect(await p.sync.rescue('bird', CODE, NEW, NEWCODE)).toBeNull()
  expect(p.sync.status()).toBe('sent')
  expect(p.sync.codeOpen()).toBe(true)
})
test('a rescue of another account puts the game that is here aside', async () => {
  await makePhone(game(33)).sync.create('sister', NEW, NEWCODE, U2)
  const p = await signUp()
  p.play(4000)
  expect(await p.sync.rescue('sister', NEWCODE, PASS, CODE)).toBeNull()
  expect(p.state).toBeNull()
  expect(coinsOf(p)).toEqual([4000])
  expect(await p.sync.choose('online')).toBeNull()
  expect(p.state!.coins).toBe(33)
})
test('a new rescue code whose answer was lost is asked for again', async () => {
  const p = await signUp()
  p.sync.codeKept()
  p.line = 'deaf'
  expect(await p.sync.newCode(PASS, NEWCODE)).toBe('offline')
  expect(p.sync.codeOpen()).toBe(true)
  p.sync.codeKept()
  p.line = 'good'
  expect(await p.sync.newCode(OTHERPASS, NEWCODE)).toBe('wrong')
  expect(p.sync.codeOpen()).toBe(false)
})
test('signing in and out many times never pushes out a game that is nowhere else', async () => {
  const p = makePhone(game(40_000, 40))
  await makePhone(game(5)).sync.create('sister', NEW, NEWCODE, U2)
  expect(await p.sync.take('sister', NEW, 'online')).toBeNull()
  for (let i = 0; i < 6; i++) {
    expect(await p.sync.signOut()).toBeNull()
    later(60 * MIN)
    expect(await p.sync.take('sister', NEW, 'online')).toBeNull()
  }
  expect(coinsOf(p)).toContain(40_000)
})
test('after deleting, its games on this phone belong to nobody, and can be played', async () => {
  const p = await signUp()
  p.play(4000)
  await p.sync.signOut()
  await signIn(p, 'online')
  await p.sync.remove(PASS)
  p.state = game(1)
  const mine = p.shelf.list().find((x) => x.coins === 4000)!
  expect(mine.nick).toBeNull()
  expect(p.sync.fromShelf(mine.id)).toBeNull()
  expect(p.state!.coins).toBe(4000)
})
test('a clock that was put back holds nothing up', async () => {
  const p = await signUp()
  p.play(700)
  later(-300 * 86_400_000)
  await p.sync.tick()
  later(6 * MIN)
  await p.sync.tick()
  expect(online()).toBe(700)
})
test('a late answer to a tab that was overtaken changes nothing', async () => {
  const p = await signUp()
  p.play(600)
  const old = p.sync
  const disk = p.disk
  // While the first is waiting for its answer, the other tab sends more.
  const setItem = disk.setItem
  let once = true
  disk.setItem = (k, v) => {
    setItem(k, v)
    if (once && k === ACCOUNT_KEY && JSON.parse(v).pending) {
      once = false
      setItem(k, JSON.stringify({ ...JSON.parse(v), pending: 'another', revision: 9 }))
    }
  }
  await old.leaving()
  expect(JSON.parse(disk.getItem(ACCOUNT_KEY)!)).toMatchObject({ revision: 9, pending: 'another' })
})
test('a loaded file that could not be stored leaves all as it was', async () => {
  const p = await signUp()
  const before = new Map(p.disk.data)
  p.sync.replaced('You loaded a file')()
  expect(p.disk.data.get(ACCOUNT_KEY)).toBe(before.get(ACCOUNT_KEY))
  expect(p.sync.status()).toBe('sent')
  expect(coinsOf(p)).toEqual([])
})
test('starting over again and again does not fill the shelf', async () => {
  const p = makePhone(game(9000, 40))
  for (let i = 0; i < 12; i++) p.sync.replaced('You started over')
  expect(p.shelf.list()).toHaveLength(3)
})
test('all that is online can be saved, and nothing in it is a secret', async () => {
  const p = await signUp()
  p.play(900)
  p.sync.replaced('You started over')
  await p.sync.leaving()
  const all = (await p.sync.everything()) as any
  expect(all.game.coins).toBe(900)
  expect(all.copies).toMatchObject([{ kind: 'replaced', game: { coins: 500 } }])
  expect(all.account).toMatchObject({ nick: 'bird' })
  expect(JSON.stringify(all)).not.toMatch(/pass|salt|"phone"|"code"/)
})
test('two phones, two accounts, deleting, signing out and full phones: every game a child gave a week to is still somewhere', async () => {
  for (let seed = 1; seed <= 40; seed++) {
    env.DB = makeD1()
    let n = seed * 104_729
    const chance = () => ((n = (n * 48271) % 2147483647), n / 2147483647)
    const phones = [makePhone(game(1000)), makePhone(game(2000))]
    const accounts = [
      { nick: 'bird', key: PASS, code: CODE },
      { nick: 'sister', key: NEW, code: NEWCODE },
    ]
    let coins = 3000
    let uid = 0
    for (let i = 0; i < 100; i++) {
      const p = phones[chance() < 0.5 ? 0 : 1]
      const { nick, key, code } = accounts[chance() < 0.5 ? 0 : 1]
      later(chance() * 10 * MIN)
      p.line = chance() < 0.7 ? 'good' : chance() < 0.5 ? 'none' : 'deaf'
      p.disk.full = chance() < 0.1
      const before = p.state?.coins ?? null
      const what = chance()
      if (what < 0.35 && p.state) p.play(++coins)
      else if (what < 0.45) await p.sync.leaving()
      else if (what < 0.55) {
        p.open()
        await p.sync.start()
      } else if (what < 0.65 && p.state) await p.sync.create(nick, key, code, String(++uid).padStart(32, '0'))
      else if (what < 0.8) {
        if (p.sync.status() === 'asks') await p.sync.choose(chance() < 0.5 && p.state ? 'here' : 'online')
        else {
          const seen = await p.sync.look(nick, key)
          if (seen.ok) await p.sync.take(nick, key, chance() < 0.5 && p.state && seen.mayUpload ? 'here' : 'online')
        }
      } else if (what < 0.87) await p.sync.signOut()
      else if (what < 0.91) await p.sync.remove(key)
      else if (what < 0.95) {
        const list = p.shelf.list()
        if (list.length) p.sync.fromShelf(list[Math.floor(chance() * list.length)].id)
      } else if (what < 0.97) p.sync.goAlone()
      else await p.sync.rescue(nick, code, key, code)
      p.disk.full = false
      if (!p.state && chance() < 0.5) p.state = game(++coins, 2)
      // The game that was here a moment ago is here, on a shelf, or online.
      if (before === null || p.state?.coins === before || (what < 0.35 && p.state)) continue
      const kept = [...phones.flatMap((x) => x.shelf.list().map((g) => g.coins)), ...env.DB.rows('games').map((g) => JSON.parse(g.text as string).coins), ...phones.map((x) => x.state?.coins)]
      expect(kept, `seed ${seed}, step ${i} (${what.toFixed(2)}): ${before} is gone`).toContain(before)
    }
  }
}, 30_000)
test('signing out of an account that was deleted elsewhere, on a full phone, keeps the game', async () => {
  const p = await signUp()
  p.play(4000)
  await p.sync.leaving()
  const b = makePhone(null)
  await signIn(b, 'online')
  await b.sync.remove(PASS)
  p.disk.full = true
  expect(await p.sync.signOut()).toBe('noRoom')
  expect(p.state!.coins).toBe(4000)
  p.disk.full = false
  expect(await p.sync.signOut()).toBeNull()
  expect(coinsOf(p)).toEqual([4000])
})
test('what was played while the phone was full is known to be unsent', async () => {
  const p = await signUp()
  p.disk.full = true
  p.play(4000)
  expect(p.sync.status()).toBe('waiting')
  p.disk.full = false
  await p.sync.leaving()
  expect(online()).toBe(4000)
  expect(p.sync.status()).toBe('sent')
})
