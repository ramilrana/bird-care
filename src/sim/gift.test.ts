import { afterEach, expect, test, vi } from 'vitest'
import { calendarDay, giftReady, giftText, takeGift } from './gift'
import { newGame } from './newGame'

const TODAY = 20_000
afterEach(() => vi.unstubAllEnvs())

test('seven gifts in turn, one a day, and then the first again', () => {
  const s = newGame('girl')
  const had = () => ({ coins: s.coins, food: s.stock.food, treats: s.stock.treats, medicine: s.stock.medicine, water: s.stock.water })
  const got = Array.from({ length: 8 }, (_, i) => {
    const before = had()
    expect(takeGift(s, TODAY + i).ok).toBe(true)
    const after = had()
    return Object.entries(after).filter(([k, n]) => n !== before[k as keyof typeof before]).map(([k, n]) => `${n - before[k as keyof typeof before]} ${k}`).join()
  })
  expect(got).toEqual(['50 coins', '10 food', '5 treats', '100 coins', '1 medicine', '10 water', '200 coins', '50 coins'])
  expect(s.coinsEarned).toBe(400)
})
test('the same day gives only one', () => {
  const s = newGame('girl')
  expect(takeGift(s, TODAY).message).toBe('Your gift: 50 coins!')
  expect(giftReady(s, TODAY)).toBe(false)
  const { coins } = s
  expect(takeGift(s, TODAY)).toMatchObject({ ok: false, message: 'Come back tomorrow for your next gift.' })
  expect(s.coins).toBe(coins)
  expect(s.gift.next).toBe(1)
})
test('a missed week loses nothing, and does not pile up', () => {
  const s = newGame('girl')
  takeGift(s, TODAY)
  expect(giftReady(s, TODAY + 8)).toBe(true)
  takeGift(s, TODAY + 8)
  expect(s.gift).toEqual({ last: TODAY + 8, next: 2 })
  expect(giftReady(s, TODAY + 8)).toBe(false)
})
test('a clock that was wrong does not stop the gifts for long', () => {
  const s = newGame('girl')
  takeGift(s, TODAY)
  expect(giftReady(s, TODAY - 1)).toBe(false)
  expect(giftReady(s, TODAY - 2)).toBe(true)
  takeGift(s, TODAY - 400)
  expect(giftReady(s, TODAY - 399)).toBe(true)
})
test('nothing when the game is over', () => {
  const s = newGame('girl')
  s.over = true
  expect(giftReady(s, TODAY)).toBe(false)
  expect(takeGift(s, TODAY).ok).toBe(false)
  expect(s.gift.last).toBeNull()
})
test('what comes next is named', () => {
  const s = newGame('girl')
  expect(giftText(s)).toBe('50 coins')
  s.gift.next = 4
  expect(giftText(s)).toBe('1 medicine')
})
test.each(['Asia/Manila', 'America/New_York', 'Pacific/Auckland'])('the day changes at midnight there, also when clocks change: %s', (zone) => {
  vi.stubEnv('TZ', zone)
  for (const [m, d] of [[2, 8], [2, 14], [10, 1], [8, 27], [3, 5], [11, 31]]) {
    const late = calendarDay(new Date(2026, m, d, 23, 59, 59))
    expect(calendarDay(new Date(2026, m, d, 0, 0, 1))).toBe(late)
    expect(calendarDay(new Date(2026, m, d + 1, 0, 0, 1))).toBe(late + 1)
  }
})
