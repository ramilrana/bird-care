import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import { createApi } from './api'
import { canProtect, makeKey } from './key'
import { forOnline, fromOnline } from './online'
import { createShelf } from './shelf'
import { makeCode, makeNickname, makePassword, nicknameProblem, passwordProblem, tidyCode, tidyNickname } from './words'

const some = () => newGame('girl', 5)
class Disk {
  data = new Map<string, string>()
  full = false
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => {
    if (this.full) throw new Error('QuotaExceededError')
    this.data.set(k, v)
  }
  removeItem = (k: string) => void this.data.delete(k)
}

// --- Keys
test('a key is long, always the same, and tells nothing of the password', async () => {
  const key = await makeKey('blueparrot47', 'sunny-kite-feather', 1000)
  expect(key).toMatch(/^[0-9a-f]{64}$/)
  expect(await makeKey('blueparrot47', 'sunny-kite-feather', 1000)).toBe(key)
  expect(await makeKey('blueparrot48', 'sunny-kite-feather', 1000)).not.toBe(key)
  expect(await makeKey('blueparrot47', 'sunny-kite-feathers', 1000)).not.toBe(key)
  // The same letters typed on another keyboard are the same password.
  expect(await makeKey('x12', 'cafe\u0301-hello', 1000)).toBe(await makeKey('x12', 'caf\u00e9-hello', 1000))
  expect(canProtect()).toBe(true)
})
test('a password gets 600,000 rounds', async () => {
  const derive = vi.spyOn(crypto.subtle, 'deriveBits')
  await makeKey('blueparrot47', 'sunny-kite-feather')
  expect((derive.mock.calls[0][0] as Pbkdf2Params).iterations).toBe(600_000)
  derive.mockRestore()
})

// --- Nicknames, passwords and codes
test('a nickname is made up: no real name, address or number', () => {
  const problem = (text: string) => nicknameProblem(text, 'Maria')
  for (const good of ['BlueParrot47', 'abc', 'Owl2027', 'x'.repeat(16)]) expect(problem(good), good).toBe('')
  for (const bad of ['', 'ab', 'x'.repeat(17), 'blue parrot', 'ana@example.com', 'ana.b', '09171234567', 'tel9171234', 'José', '<b>']) expect(problem(bad), bad).not.toBe('')
  expect(problem('maria')).toMatch(/real name/)
  expect(problem('Maria2015')).toMatch(/real name/)
  for (const [name, nick] of [['Maria Santos', 'maria2015'], ['Maria Santos', 'santosmaria'], ['Juan Cruz', 'juan'], ['José', 'jose12'], ['Ma. Ana', 'bird_ana'.replace('_', '')]]) expect(nicknameProblem(nick, name), nick).toMatch(/real name/)
  expect(nicknameProblem('Birdie', '')).toBe('')
  expect(tidyNickname('  BlueParrot47 ')).toBe('blueparrot47')
})
test('made-up nicknames and passwords are always good, and differ', () => {
  const nicks = Array.from({ length: 300 }, makeNickname)
  for (const n of nicks) expect(nicknameProblem(n, ''), n).toBe('')
  expect(new Set(nicks).size).toBeGreaterThan(250)
  const passwords = Array.from({ length: 300 }, makePassword)
  for (const p of passwords) expect(passwordProblem(p, 'blueparrot47'), p).toBe('')
  expect(new Set(passwords).size).toBe(300)
})
test('weak passwords are refused with a kind word', () => {
  for (const bad of ['', 'short', '12345678', '123456789', 'password', 'Password1', 'aaaaaaaa', 'qwertyui', 'iloveyou', 'BlueParrot47', 'blueparrot47', '        ', 'butterfly', 'butterflies', 'jollibee', 'pokemon123', 'basketball', 'dragon12345', 'q1w2e3r4t5', 'pilipinas1', 'mahal kita', '147258369', '1472583690', 'elephant2015', 'i-love-you']) expect(passwordProblem(bad, 'BlueParrot47'), bad).not.toBe('')
  for (const good of ['my cat eats kiwis', 'sunny-kite', 'Regen8Bogen', 'x7KqPp9zR2vL']) expect(passwordProblem(good, 'BlueParrot47'), good).toBe('')
})
test('a rescue code can be written down and typed again', () => {
  const code = makeCode()
  expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$/)
  expect(tidyCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(code)
  expect(tidyCode('ABCD-EFGH')).toBeNull()
  expect(tidyCode('')).toBeNull()
  expect(new Set(Array.from({ length: 200 }, makeCode)).size).toBe(200)
})

// --- The game on its way
test('the typed name of the child stays on the phone', () => {
  const s = some()
  s.playerName = 'Maria'
  const text = forOnline(s)!
  expect(text).not.toContain('Maria')
  expect(s.playerName).toBe('Maria')
  expect(fromOnline(text)).toEqual({ ok: true, state: { ...s, playerName: '' } })
})
test('a game that another phone would refuse is not sent', () => {
  const s = some()
  s.cages[0].birds[0].look = 'dodo'
  expect(forOnline(s)).toBeNull()
})
test('an older game is upgraded, a newer one is told apart from a broken one', () => {
  const { dogs, pup, ...rest } = some() as any
  expect(fromOnline(JSON.stringify({ ...rest, version: 9, dog: null }))).toMatchObject({ ok: true, state: { version: 10, dogs: [] } })
  expect(fromOnline(JSON.stringify({ ...some(), version: 11 }))).toEqual({ ok: false, why: 'update' })
  for (const bad of ['', 'x', 'null', '{}', JSON.stringify({ ...some(), coins: -1 })]) expect(fromOnline(bad)).toEqual({ ok: false, why: 'broken' })
})

// --- Talking to the server
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())
test('a call sends to the right place, with the key of the phone', async () => {
  const fetch = vi.fn(async () => Response.json({ ok: true, revision: 3 }))
  const api = createApi('https://accounts.example', fetch)
  expect(await api('load', {}, { phone: 'me.key' })).toEqual({ ok: true, revision: 3 })
  expect(fetch).toHaveBeenCalledWith('https://accounts.example/v1/load', expect.objectContaining({ method: 'POST', body: '{}', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', authorization: 'Bearer me.key' } }))
})
test('whatever goes wrong is an answer, never a fault', async () => {
  const answers: (() => Promise<Response>)[] = [
    async () => Promise.reject(new TypeError('Failed to fetch')),
    async () => new Response('<html>Error 1027</html>', { status: 429 }),
    async () => Response.json({ ok: false, why: 'later' }, { status: 500 }),
    async () => Response.json(null),
    async () => Response.json({ nonsense: 1 }),
  ]
  for (const a of answers) expect(await createApi('https://x', a)('load', {})).toEqual({ ok: false, why: 'offline' })
  expect(await createApi('https://x', async () => Response.json({ ok: false, why: 'wrong' }))('signin', {})).toEqual({ ok: false, why: 'wrong' })
})
test('it waits no longer than 15 seconds', async () => {
  const api = createApi('https://x', (_, init) => new Promise((_done, no) => init!.signal!.addEventListener('abort', () => no(new Error('aborted')))))
  const answer = api('load', {})
  await vi.advanceTimersByTimeAsync(15_001)
  expect(await answer).toEqual({ ok: false, why: 'offline' })
})

// --- The shelf
test('games put aside can be taken back, for 30 days', () => {
  const disk = new Disk()
  let now = 1_900_000_000_000
  const shelf = createShelf(disk as unknown as Storage, () => now)
  const put = (coins: number, options = {}, nick: string | null = null) => {
    now += 1000
    return shelf.put({ ...some(), coins }, 'chose the other', nick, options)
  }
  for (const coins of [1, 2, 3, 4]) expect(put(coins, {}, coins === 4 ? 'me' : null)).toBe(true)
  expect(shelf.list().map((x) => [x.coins, x.nick])).toEqual([[4, 'me'], [3, null], [2, null], [1, null]])
  // One is taken down in the same moment as another is put there.
  const three = shelf.list()[1]
  expect(shelf.read(three.id)).toMatchObject({ coins: 3 })
  put(9, { without: three.id })
  expect(shelf.list().map((x) => x.coins)).toEqual([9, 4, 2, 1])
  shelf.free('me')
  expect(shelf.list().every((x) => x.nick === null)).toBe(true)
  now += 31 * 86_400_000
  expect(shelf.list()).toEqual([])
})
test('when the shelf is full, spare games go first, and one that is nowhere else never', () => {
  const disk = new Disk()
  let now = 1_900_000_000_000
  const shelf = createShelf(disk as unknown as Storage, () => (now += 1000))
  const put = (coins: number, spare: boolean) => shelf.put({ ...some(), coins }, 'x', null, { spare })
  put(1, false)
  for (const coins of [11, 12, 13, 14, 15]) put(coins, true)
  expect(shelf.list().map((x) => x.coins)).toEqual([15, 14, 13, 1])
  for (const coins of [2, 3, 4, 5, 6, 7, 8]) expect(put(coins, false)).toBe(true)
  expect(shelf.list().map((x) => x.coins)).toEqual([8, 7, 6, 5, 4, 3, 2, 1])
  expect(put(9, false)).toBe(false)
  expect(shelf.list()).toHaveLength(8)
})
test('a clock that was changed for a moment deletes nothing', () => {
  const disk = new Disk()
  let now = 1_900_000_000_000
  const shelf = createShelf(disk as unknown as Storage, () => now)
  shelf.put({ ...some(), coins: 1 }, 'x', null)
  now += 40 * 86_400_000
  shelf.put({ ...some(), coins: 2 }, 'x', null)
  now -= 40 * 86_400_000
  expect(shelf.list().map((x) => x.coins)).toEqual([2, 1])
  // Put there while the clock said 1970.
  now = 5
  shelf.put({ ...some(), coins: 3 }, 'x', null)
  now = 1_900_000_000_000
  expect(shelf.list().map((x) => x.coins)).toContain(3)
})
test('with no room on the phone nothing is claimed to be kept, and nothing is lost', () => {
  const disk = new Disk()
  const shelf = createShelf(disk as unknown as Storage, () => 5)
  shelf.put({ ...some(), coins: 1 }, 'x', null)
  disk.full = true
  expect(shelf.put({ ...some(), coins: 2 }, 'x', null)).toBe(false)
  disk.full = false
  expect(shelf.list().map((x) => x.coins)).toEqual([1])
  disk.data.set('bird-care.shelf', '{oops')
  expect(shelf.list()).toEqual([])
  expect(createShelf(null, () => 5).put(some(), 'x', null)).toBe(false)
})
