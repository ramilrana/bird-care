import { beforeEach, expect, test } from 'vitest'
import { newGame } from '../sim/newGame'
import { createSaveStore, KEY, PREVIOUS_KEY } from './save'

class MemoryStorage {
  data = new Map<string, string>()
  full = false
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => {
    if (this.full) throw new Error('QuotaExceededError')
    this.data.set(k, v)
  }
  removeItem = (k: string) => void this.data.delete(k)
}
let disk: MemoryStorage
const open = (session = 'tab-a') => createSaveStore(disk as unknown as Storage, session)
beforeEach(() => {
  disk = new MemoryStorage()
})

test('a saved game comes back the same', () => {
  const s = newGame('boy')
  s.coins = 321
  expect(open().save(s, 1000)).toBe('saved')
  expect(open().load()).toEqual({ state: s, savedAt: 1000, from: 'main' })
})
test('with no save there is nothing to load', () => expect(open().load()).toBeNull())
test('a cut-off save falls back to the one before', () => {
  const store = open()
  const first = newGame('girl')
  store.save(first, 1)
  store.save({ ...first, coins: 7 }, 2)
  disk.data.set(KEY, disk.data.get(KEY)!.slice(0, 60))
  expect(open().load()).toEqual({ state: first, savedAt: 1, from: 'backup' })
})
test.each([
  ['another version', (x: any) => (x.state.version = 99)],
  ['coins that are not a number', (x: any) => (x.state.coins = 'lots')],
  ['negative stock', (x: any) => (x.state.stock.food = -1)],
  ['no cages', (x: any) => (x.state.cages = [])],
  ['a broken bird', (x: any) => (x.state.cages[0].birds[0].health = null)],
  ['no saved time', (x: any) => delete x.savedAt],
])('%s counts as damaged', (_what, harm) => {
  open().save(newGame('girl'), 1)
  const x = JSON.parse(disk.data.get(KEY)!)
  harm(x)
  disk.data.set(KEY, JSON.stringify(x))
  expect(open().load()).toBeNull()
})
test('a damaged save never replaces a good backup', () => {
  const store = open()
  const good = newGame('girl')
  store.save(good, 1)
  store.save(good, 2)
  disk.data.set(KEY, '{oops')
  store.save({ ...good, coins: 9 }, 3)
  expect(JSON.parse(disk.data.get(PREVIOUS_KEY)!).savedAt).toBe(1)
})
test('blocked or full storage is reported, not thrown', () => {
  expect(createSaveStore(null, 'x').save(newGame('girl'), 1)).toBe('failed')
  expect(createSaveStore(null, 'x').load()).toBeNull()
  disk.full = true
  expect(open().save(newGame('girl'), 1)).toBe('failed')
})
test('starting over removes both saves', () => {
  const store = open()
  store.save(newGame('girl'), 1)
  store.save(newGame('girl'), 2)
  store.clear()
  expect(disk.data.size).toBe(0)
})
test('a tab never saves over progress made in another tab', () => {
  const a = open('tab-a')
  a.save(newGame('girl'), 1)
  const b = open('tab-b')
  const newer = { ...b.load()!.state, coins: 777 }
  expect(b.save(newer, 2)).toBe('saved')
  expect(a.save(newGame('girl'), 3)).toBe('taken')
  expect(open('tab-c').load()!.state.coins).toBe(777)
})
test('a damaged save from anywhere can be replaced', () => {
  const a = open('tab-a')
  a.save(newGame('girl'), 1)
  disk.data.set(KEY, '{oops')
  expect(a.save(newGame('girl'), 2)).toBe('saved')
})
test('a save that exists but cannot be read is reported', () => {
  expect(open().unreadable()).toBe(false)
  open().save(newGame('girl'), 1)
  expect(open().unreadable()).toBe(false)
  disk.data.set(KEY, '{oops')
  expect(open().unreadable()).toBe(true)
})
