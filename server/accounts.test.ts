import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import server from './accounts.js'
import { makeD1 } from './d1-for-tests'

const PAGE = 'https://birds.example'
const DAY = 86_400_000
let env: { DB: ReturnType<typeof makeD1>; PEPPER: string; PAGE: string }
let country: string | undefined
let ip: string
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T10:00:00Z') })
  env = { DB: makeD1(), PEPPER: 'e'.repeat(64), PAGE }
  country = 'PH'
  ip = '203.0.113.7'
})
afterEach(() => vi.useRealTimers())
const later = (ms: number) => vi.setSystemTime(Date.now() + ms)

const hex = (c: string) => c.repeat(64)
const [PASS, CODE, OTHER, NEW] = ['a', 'b', 'c', 'd'].map(hex)
const uidOf = (nick: string) => [...nick].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').padEnd(32, '0').slice(0, 32)
const game = (coins: number) => JSON.stringify({ version: 10, playerName: '', coins })
const raw = async (path: string, body: unknown, phone?: string, more: { method?: string; origin?: string | null } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': ip }
  if (more.origin !== null) headers.origin = more.origin ?? PAGE
  if (phone) headers.authorization = `Bearer ${phone}`
  const method = more.method ?? 'POST'
  const request = new Request(`https://accounts.example/v1/${path}`, { method, headers, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined })
  Object.defineProperty(request, 'cf', { value: country ? { country } : undefined })
  return server.fetch(request, env)
}
/** A new account gets a number of its own unless the test gives one. */
const call = async (path: string, body: any = {}, phone?: string): Promise<any> => (await raw(path, path === 'create' && body && !('uid' in body) ? { ...body, uid: uidOf(String(body.nick)) } : body, phone)).json()
const create = async (nick = 'blueparrot47', coins = 500) => {
  const made = await call('create', { nick, key: PASS, code: CODE, agreed: true, state: game(coins), mark: 'm-first' })
  expect(made).toMatchObject({ ok: true, revision: 1 })
  return made.phone as string
}
const save = (phone: string, revision: number, coins: number, more = {}) => call('save', { revision, mark: `m-${coins}`, state: game(coins), replaces: false, ...more }, phone)

// --- Accounts
test('an account is made with its first game, and nothing readable but the nickname and the game', async () => {
  const phone = await create()
  const [row] = env.DB.rows('accounts')
  expect(row).toMatchObject({ nick: 'blueparrot47', revision: 1 })
  const all = JSON.stringify(['accounts', 'games', 'tries'].map((t) => env.DB.rows(t)))
  for (const secret of [PASS, CODE, phone.split('.')[1], ip]) expect(all).not.toContain(secret)
  expect(row.pass).not.toBe(row.code)
  expect(await call('load', {}, phone)).toEqual({ ok: true, revision: 1, state: game(500) })
})
test('a nickname is there only once, and it must be a decent one', async () => {
  await create()
  const next = (nick: unknown) => call('create', { nick, key: PASS, code: CODE, agreed: true, state: game(1), mark: 'm' })
  expect(await next('blueparrot47')).toEqual({ ok: false, why: 'taken' })
  for (const nick of ['ab', 'x'.repeat(17), 'Blue', 'blue parrot', 'ana@mail', '09171234567', 7, null, undefined, ['abc'], "a';--"]) expect(await next(nick), String(nick)).toEqual({ ok: false, why: 'bad' })
  expect(env.DB.rows('accounts')).toHaveLength(1)
})
test('only from the Philippines, and only when a grown-up agreed', async () => {
  const make = (more = {}) => call('create', { nick: 'newbird', key: PASS, code: CODE, agreed: true, state: game(1), mark: 'm', ...more })
  expect(await make({ agreed: false })).toEqual({ ok: false, why: 'bad' })
  for (const c of ['US', 'T1', undefined]) {
    country = c
    expect(await make()).toEqual({ ok: false, why: 'notHere' })
  }
  country = 'PH'
  const phone = (await make()).phone
  // Somebody who travels keeps the game.
  country = 'JP'
  expect(await call('load', {}, phone)).toMatchObject({ ok: true })
  expect(await call('signin', { nick: 'newbird', key: PASS, take: true })).toMatchObject({ ok: true })
  expect(JSON.stringify(env.DB.rows('accounts'))).not.toMatch(/PH|JP/)
})
test('signing in first looks, and only then takes the account over', async () => {
  const first = await create()
  const look = await call('signin', { nick: 'blueparrot47', key: PASS, take: false })
  expect(look).toEqual({ ok: true, uid: uidOf('blueparrot47'), revision: 1, state: game(500), phone: null })
  expect(await call('load', {}, first)).toMatchObject({ ok: true })
  const taken = await call('signin', { nick: 'blueparrot47', key: PASS, take: true })
  expect(taken).toMatchObject({ ok: true, revision: 1, state: game(500) })
  // One phone at a time.
  expect(await call('load', {}, first)).toEqual({ ok: false, why: 'signedOut' })
  expect(await save(first, 1, 9)).toEqual({ ok: false, why: 'signedOut' })
  expect(await save(taken.phone, 1, 9)).toEqual({ ok: true, revision: 2 })
})
test('a wrong nickname and a wrong password get the same answer', async () => {
  await create()
  const wrong = await raw('signin', { nick: 'blueparrot47', key: OTHER, take: true })
  const nobody = await raw('signin', { nick: 'nobody', key: PASS, take: true })
  expect(await wrong.json()).toEqual({ ok: false, why: 'wrong' })
  expect(await nobody.json()).toEqual({ ok: false, why: 'wrong' })
  expect(wrong.status).toBe(nobody.status)
})
test('the rescue code sets a new password and a new code, and signs all phones out', async () => {
  const phone = await create()
  expect(await call('rescue', { nick: 'blueparrot47', code: OTHER, newKey: NEW, newCode: NEW })).toEqual({ ok: false, why: 'wrong' })
  expect(await call('rescue', { nick: 'nobody', code: CODE, newKey: NEW, newCode: NEW })).toEqual({ ok: false, why: 'wrong' })
  expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: NEW, newCode: OTHER })).toMatchObject({ ok: true })
  expect(await call('load', {}, phone)).toEqual({ ok: false, why: 'signedOut' })
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).toEqual({ ok: false, why: 'wrong' })
  expect(await call('signin', { nick: 'blueparrot47', key: NEW, take: true })).toMatchObject({ ok: true, state: game(500) })
  expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: PASS, newCode: CODE })).toEqual({ ok: false, why: 'wrong' })
})
test('a new password, a new code and deleting ask for the password, not only for the phone', async () => {
  const phone = await create()
  for (const [path, more] of [['password', { newKey: NEW }], ['code', { newCode: NEW }], ['delete', {}]] as const) {
    expect(await call(path, { key: OTHER, ...more }, phone), path).toEqual({ ok: false, why: 'wrong' })
    expect(await call(path, { key: PASS, ...more }), path).toEqual({ ok: false, why: 'signedOut' })
  }
  expect(await call('password', { key: PASS, newKey: NEW }, phone)).toEqual({ ok: true })
  expect(await call('load', {}, phone)).toMatchObject({ ok: true })
  expect(await call('code', { key: NEW, newCode: OTHER }, phone)).toEqual({ ok: true })
  expect(await call('rescue', { nick: 'blueparrot47', code: OTHER, newKey: PASS, newCode: CODE })).toMatchObject({ ok: true })
})
test('signing out ends the key of the phone, and deleting leaves nothing', async () => {
  const phone = await create()
  expect(await call('signout', {}, phone)).toEqual({ ok: true })
  expect(await call('load', {}, phone)).toEqual({ ok: false, why: 'signedOut' })
  const again = (await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).phone
  await save(again, 1, 2, { replaces: true })
  expect(await call('delete', { key: PASS }, again)).toEqual({ ok: true })
  expect(env.DB.rows('accounts')).toEqual([])
  expect(env.DB.rows('games')).toEqual([])
  expect(await call('load', {}, again)).toEqual({ ok: false, why: 'signedOut' })
})
test('it can be seen what is kept', async () => {
  const phone = await create()
  expect(await call('see', {}, phone)).toEqual({ ok: true, uid: uidOf('blueparrot47'), nick: 'blueparrot47', made: 20878, used: 20878, agreed: 20878, copies: [{ kind: 'now', revision: 1, day: 20878, size: game(500).length }] })
})
test('accounts nobody used for a year go by themselves, others stay', async () => {
  const old = await create('oldbird')
  const kept = await create('newbird')
  later(200 * DAY)
  await save(kept, 1, 3)
  later(166 * DAY)
  await server.scheduled({}, env)
  expect(env.DB.rows('accounts').map((a) => a.nick)).toEqual(['newbird'])
  expect(new Set(env.DB.rows('games').map((g) => g.account)).size).toBe(1)
  expect(env.DB.rows('tries')).toEqual([])
  expect(await call('load', {}, old)).toEqual({ ok: false, why: 'signedOut' })
})

// --- Saved games
test('a save counts only on top of the one the phone knows', async () => {
  const phone = await create()
  expect(await save(phone, 1, 600)).toEqual({ ok: true, revision: 2 })
  expect(await save(phone, 1, 700)).toEqual({ ok: false, why: 'newer' })
  expect(await save(phone, 5, 700)).toEqual({ ok: false, why: 'newer' })
  expect(await call('load', {}, phone)).toEqual({ ok: true, revision: 2, state: game(600) })
})
test('the same sending twice is one save, though the answer was lost', async () => {
  const phone = await create()
  expect(await save(phone, 1, 600)).toEqual({ ok: true, revision: 2 })
  expect(await save(phone, 1, 600)).toEqual({ ok: true, revision: 2 })
  expect(await save(phone, 2, 700)).toEqual({ ok: true, revision: 3 })
  // One that was overtaken is not taken for the last one.
  expect(await save(phone, 1, 600)).toEqual({ ok: false, why: 'newer' })
})
test('two saves at the same moment: one of them wins', async () => {
  const phone = await create()
  const both = await Promise.all([save(phone, 1, 1), save(phone, 1, 2)])
  expect(both.filter((r) => r.ok)).toHaveLength(1)
  expect(env.DB.rows('games').filter((g) => g.kind === 'now')).toHaveLength(1)
})
test('the last copy of each of the last three days of play is kept', async () => {
  const phone = await create()
  let revision = 1
  for (let day = 1; day <= 5; day++) {
    later(DAY)
    for (const n of [0, 1]) expect(await save(phone, revision++, day * 10 + n)).toMatchObject({ ok: true })
  }
  const { copies } = await call('see', {}, phone)
  expect(copies.map((c: any) => c.kind)).toEqual(['now', 'day', 'day', 'day'])
  const texts = await Promise.all(copies.slice(1).map(async (c: any) => (await call('copy', { kind: c.kind, revision: c.revision }, phone)).state))
  expect(texts).toEqual([game(41), game(31), game(21)])
})
test('a game that was replaced stays for 30 days, at most five of them', async () => {
  const phone = await create()
  expect(await save(phone, 1, 1, { replaces: true })).toEqual({ ok: true, revision: 2 })
  const replaced = async () => (await call('see', {}, phone)).copies.filter((c: any) => c.kind === 'replaced')
  expect(await call('copy', { kind: 'replaced', revision: 1 }, phone)).toEqual({ ok: true, state: game(500) })
  for (let i = 2; i < 9; i++) await save(phone, i, i, { replaces: true })
  expect((await replaced()).map((c: any) => c.revision)).toEqual([8, 7, 6, 5, 4])
  later(31 * DAY)
  await save(phone, 9, 99)
  expect(await replaced()).toEqual([])
  expect(await call('copy', { kind: 'replaced', revision: 8 }, phone)).toEqual({ ok: false, why: 'bad' })
})
test('nobody reaches the game of another', async () => {
  const mine = await create('mine')
  const theirs = await create('theirs', 9)
  const [, secret] = mine.split('.')
  expect(await call('load', {}, `theirs.${secret}`)).toEqual({ ok: false, why: 'signedOut' })
  expect(await call('load', {}, `mine.${theirs.split('.')[1]}`)).toEqual({ ok: false, why: 'signedOut' })
  await save(mine, 1, 1, { replaces: true })
  expect(await call('copy', { kind: 'replaced', revision: 1 }, theirs)).toEqual({ ok: false, why: 'bad' })
  expect(await call('load', {}, theirs)).toMatchObject({ state: game(9) })
})

// --- What it takes, and how often
test('only what is expected is taken', async () => {
  const phone = await create()
  const good = { revision: 1, mark: 'm-2', state: game(2), replaces: false }
  for (const bad of [{ revision: '1' }, { revision: -1 }, { revision: 1.5 }, { mark: '' }, { mark: 5 }, { mark: 'x'.repeat(65) }, { state: { version: 10 } }, { state: 'no json' }, { state: '[]' }, { state: '5' }, { replaces: 'yes' }, { state: undefined }, { state: JSON.stringify({ version: 10, playerName: 'Ana' }) }])
    expect(await call('save', { ...good, ...bad }, phone), JSON.stringify(bad)).toEqual({ ok: false, why: 'bad' })
  for (const body of ['', 'null', '[]', '"x"', '{']) expect(await call('save', body, phone), body).toEqual({ ok: false, why: 'bad' })
  for (const key of ['', 'A'.repeat(64), 'a'.repeat(63), 7, null]) expect(await call('signin', { nick: 'blueparrot47', key, take: true })).toEqual({ ok: false, why: 'bad' })
  for (const key of ['', 'x', 'blueparrot47', 'blueparrot47.', `.${hex('a')}`, 'a.b.c', 'constructor.x']) expect(await call('load', {}, key), key).toEqual({ ok: false, why: 'signedOut' })
  expect(await call('save', { ...good, state: JSON.stringify({ x: 'y'.repeat(50_000) }) }, phone)).toEqual({ ok: false, why: 'tooBig' })
  expect(await call('save', 'z'.repeat(100_000), phone)).toEqual({ ok: false, why: 'tooBig' })
  expect((await call('nothing', {}, phone)).ok).toBe(false)
  expect(await call('__proto__', {}, phone)).toEqual({ ok: false, why: 'bad' })
  expect(await call('load', {}, phone)).toEqual({ ok: true, revision: 1, state: game(500) })
})
test('only the page of the game gets an answer', async () => {
  for (const origin of ['https://evil.example', 'null', null, `${PAGE}.evil.example`]) {
    const r = await raw('signin', { nick: 'blueparrot47', key: PASS, take: true }, undefined, { origin })
    expect(r.status).toBe(403)
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
  }
  const ask = await raw('save', {}, undefined, { method: 'OPTIONS' })
  expect(ask.status).toBe(204)
  expect(ask.headers.get('access-control-allow-origin')).toBe(PAGE)
  expect(ask.headers.get('access-control-allow-headers')).toMatch(/authorization/)
  expect((await raw('load', {}, undefined, { method: 'GET' })).status).toBe(405)
  const r = await raw('load', {})
  expect(r.headers.get('access-control-allow-origin')).toBe(PAGE)
  expect(r.headers.get('cache-control')).toBe('no-store')
})
const wrong = (nick = 'blueparrot47') => call('signin', { nick, key: OTHER, take: true })
test('ten tries for one nickname from one place, then a pause of 15 minutes', async () => {
  const phone = await create()
  for (let i = 0; i < 10; i++) expect(await wrong()).toEqual({ ok: false, why: 'wrong' })
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).toEqual({ ok: false, why: 'wait' })
  // A phone that is signed in notices nothing, and the way back with the code is open.
  expect(await save(phone, 1, 3)).toMatchObject({ ok: true })
  // From elsewhere it still goes.
  ip = '198.51.100.4'
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: false })).toMatchObject({ ok: true })
  ip = '203.0.113.7'
  later(15 * 60_000 + 1)
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).toMatchObject({ ok: true })
})
test('a hundred tries a day for one nickname, from however many places, and the rescue code still helps', async () => {
  await create()
  for (let i = 0; i < 100; i++) {
    ip = `198.51.${i}.1`
    expect(await wrong()).toEqual({ ok: false, why: 'wrong' })
  }
  ip = '192.0.2.1'
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).toEqual({ ok: false, why: 'wait' })
  expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: NEW, newCode: NEW })).toMatchObject({ ok: true, phone: expect.any(String) })
})
test('sixty tries an hour from one place, whatever the nicknames', async () => {
  for (let i = 0; i < 60; i++) expect(await wrong(`bird${i}`)).toEqual({ ok: false, why: 'wrong' })
  expect(await wrong('birdx')).toEqual({ ok: false, why: 'wait' })
  later(3_600_001)
  expect(await wrong('birdx')).toEqual({ ok: false, why: 'wrong' })
})
test('twenty tries a day with a rescue code from one place, and a stranger with wrong ones shuts nobody out', async () => {
  await create()
  const rescue = (code: string) => call('rescue', { nick: 'blueparrot47', code, newKey: NEW, newCode: NEW })
  for (let i = 0; i < 20; i++) expect(await rescue(OTHER)).toEqual({ ok: false, why: 'wrong' })
  expect(await rescue(CODE)).toEqual({ ok: false, why: 'wait' })
  ip = '198.51.100.9'
  const back = await rescue(CODE)
  expect(back).toMatchObject({ ok: true, revision: 1 })
  // It is signed in with it, however many wrong passwords somebody tried.
  expect(await call('load', {}, back.phone)).toMatchObject({ ok: true, state: game(500) })
})
test('thirty new accounts a day from one place, and one IPv6 home counts as one place', async () => {
  const make = (i: number) => call('create', { nick: `bird${i}`, key: PASS, code: CODE, agreed: true, state: game(1), mark: 'm' })
  for (let i = 0; i < 30; i++) {
    ip = `2001:db8:1:2:${i}::1`
    expect((await make(i)).ok).toBe(true)
  }
  expect(await make(99)).toEqual({ ok: false, why: 'wait' })
  ip = '2001:db8:1:3::1'
  expect((await make(99)).ok).toBe(true)
})
test('a thousand tries at once get no further than one after another', async () => {
  await create()
  const all = await Promise.all(Array.from({ length: 200 }, () => wrong()))
  expect(all.filter((r) => r.why === 'wrong').length).toBeLessThanOrEqual(10)
  // Once it is blocked, more tries write nothing more.
  const before = JSON.stringify(env.DB.rows('tries'))
  await wrong()
  expect(JSON.stringify(env.DB.rows('tries'))).toBe(before)
})
test('a fault inside is told in one word, and nothing leaks', async () => {
  env.DB.prepare = () => {
    throw new Error('secret table names')
  }
  const r = await raw('signin', { nick: 'blueparrot47', key: PASS, take: true })
  expect(r.status).toBe(500)
  expect(await r.json()).toEqual({ ok: false, why: 'later' })
  expect(r.headers.get('access-control-allow-origin')).toBe(PAGE)
})
test('without its secret the server does nothing', async () => {
  for (const pepper of ['', undefined, 'https://bird-care-trial.pages.dev', 'E'.repeat(64), `${'e'.repeat(64)} `]) {
    env.PEPPER = pepper as string
    expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true }), String(pepper)).toEqual({ ok: false, why: 'later' })
  }
})

// --- What the review found
/** Runs something in the middle of a call, just before its writing. */
const inBetween = (what: RegExp, act: () => Promise<unknown>) => {
  const real = env.DB.prepare
  let done = false
  env.DB.prepare = (sql: string) => {
    const wrap = (s: any): any => ({ ...s, bind: (...v: unknown[]) => wrap(s.bind(...v)), run: async () => (what.test(sql) && !done && ((done = true), await act()), s.run()) })
    return wrap(real(sql))
  }
  return () => done
}
test('a rescue at the same moment wins over the old password', async () => {
  const phone = await create()
  const rescue = async () => expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: NEW, newCode: OTHER })).toMatchObject({ ok: true })
  const signedIn = inBetween(/UPDATE accounts SET phone = \?, used/, rescue)
  expect(await call('signin', { nick: 'blueparrot47', key: PASS, take: true })).toEqual({ ok: false, why: 'wrong' })
  expect(signedIn()).toBe(true)
  expect(await call('load', {}, phone)).toEqual({ ok: false, why: 'signedOut' })
  expect(await call('signin', { nick: 'blueparrot47', key: NEW, take: true })).toMatchObject({ ok: true })
})
test('and an old password cannot be changed by somebody who still has it', async () => {
  const phone = await create()
  inBetween(/UPDATE accounts SET pass = \? WHERE/, () => call('rescue', { nick: 'blueparrot47', code: CODE, newKey: NEW, newCode: OTHER }))
  expect(await call('password', { key: PASS, newKey: PASS.replaceAll('a', '9') }, phone)).toEqual({ ok: false, why: 'wrong' })
  expect(await call('signin', { nick: 'blueparrot47', key: NEW, take: true })).toMatchObject({ ok: true })
})
test('the number of a deleted account is never given to another', async () => {
  const phone = await create('first')
  const [{ id }] = env.DB.rows('accounts')
  await call('delete', { key: PASS }, phone)
  await create('second')
  expect(env.DB.rows('accounts')[0].id).not.toBe(id)
})
test('a rescue whose answer was lost can be sent again', async () => {
  await create()
  const again = () => call('rescue', { nick: 'blueparrot47', code: CODE, newKey: NEW, newCode: OTHER })
  expect(await again()).toMatchObject({ ok: true })
  const second = await again()
  expect(second).toMatchObject({ ok: true })
  expect(await call('load', {}, second.phone)).toMatchObject({ ok: true })
  // Also with another password, as whoever has the new code may set one. Without it the old one is worth nothing.
  expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: PASS, newCode: OTHER })).toMatchObject({ ok: true })
  expect(await call('rescue', { nick: 'blueparrot47', code: CODE, newKey: PASS, newCode: CODE.replaceAll('b', '7') })).toEqual({ ok: false, why: 'wrong' })
})
test('strangers with wrong passwords do not keep a signed-in phone from its own account', async () => {
  const phone = await create()
  for (let i = 0; i < 100; i++) {
    ip = `198.51.${i}.1`
    await wrong()
  }
  expect(await call('password', { key: PASS, newKey: NEW }, phone)).toEqual({ ok: true })
  expect(await call('delete', { key: NEW }, phone)).toEqual({ ok: true })
})
test('whoever holds a phone cannot try passwords for ever', async () => {
  const phone = await create()
  for (let i = 0; i < 20; i++) expect(await call('delete', { key: OTHER }, phone)).toEqual({ ok: false, why: 'wrong' })
  expect(await call('delete', { key: PASS }, phone)).toEqual({ ok: false, why: 'wait' })
})
test('good sign-ins are not counted, as many children share one address', async () => {
  await create()
  for (let i = 0; i < 80; i++) expect((await call('signin', { nick: 'blueparrot47', key: PASS, take: i % 2 === 0 })).ok).toBe(true)
})
test('a count of tries is gone soon after it ended, without the daily run', async () => {
  await wrong('somebody')
  expect(env.DB.rows('tries').length).toBeGreaterThan(0)
  later(DAY + 1)
  await wrong('another')
  expect(env.DB.rows('tries').every((t) => (t.ends as number) > Date.now())).toBe(true)
})
test('a save that was on its way when another phone took over does not count', async () => {
  const phone = await create()
  const batch = env.DB.batch
  env.DB.batch = async (list) => {
    env.DB.batch = batch
    await call('signin', { nick: 'blueparrot47', key: PASS, take: true })
    return batch(list)
  }
  expect(await save(phone, 1, 9)).toEqual({ ok: false, why: 'signedOut' })
  expect(env.DB.rows('games').map((g) => g.text)).toEqual([game(500)])
})
test('one account cannot use up the day for all', async () => {
  const phone = await create()
  let revision = 1
  for (let i = 0; i < 600; i++) revision = (await save(phone, revision, i)).revision
  expect(revision).toBe(601)
  expect(await save(phone, revision, 7777)).toEqual({ ok: false, why: 'wait' })
  later(DAY)
  expect(await save(phone, revision, 7777)).toMatchObject({ ok: true })
})
test('it says beforehand whether accounts can be made from here', async () => {
  expect(await call('here')).toEqual({ ok: true })
  country = 'US'
  expect(await call('here')).toEqual({ ok: false, why: 'notHere' })
  expect(['accounts', 'games', 'tries'].flatMap((t) => env.DB.rows(t))).toEqual([])
})
test('days are those of the Philippines, as parents see them', async () => {
  // Half past midnight on the 2nd in Manila, still the 1st in London.
  vi.setSystemTime(new Date('2027-03-01T16:30:00Z'))
  const phone = await create()
  expect((await call('see', {}, phone)).made).toBe(Date.UTC(2027, 2, 2) / DAY)
})

// --- Setting up
test('the setup text also works when the Console of Cloudflare puts it on one line', () => {
  const { DatabaseSync } = (process as unknown as { getBuiltinModule(name: string): any }).getBuiltinModule('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('server/schema.sql', 'utf8').replace(/\s+/g, ' '))
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()
  expect(tables.map((t: { name: string }) => t.name)).toEqual(['accounts', 'games', 'tries'])
})
