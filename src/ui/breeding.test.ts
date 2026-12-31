// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newBird } from '../sim/breeding'
import { newGame } from '../sim/newGame'
import { sellEgg, takeMate } from '../sim/trade'
import type { Bird, GameState } from '../sim/types'
import { createAwaySummary } from './awaySummary'
import { createCagePanel } from './cagePanel'
import { createGameOver } from './gameOver'
import { alertsFor, createHud } from './hud'
import { createNestPanel } from './nestPanel'
import { createSelling } from './selling'
import { createSupplies } from './supplies'
import { createToast } from './toast'

let root: HTMLElement
let s: GameState
beforeEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
})
const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]'))
const label = (b: Element) => b.getAttribute('aria-label') ?? b.textContent ?? ''
const button = (name: RegExp) => {
  const all = buttons().filter((b) => name.test(label(b)))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}: ${buttons().map(label).join(' | ')}`)
  return all[0]
}
const add = (over: Partial<Bird> = {}) => {
  const b = newBird(s, { sex: 'male', look: 'lovebird-green', place: 'young', grown: true, gifted: false, ageDays: 2 })
  Object.assign(b, over)
  s.cages[0].birds.push(b)
  return b
}
const layEggs = () => (s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: 'lovebird-violet', progress: 0 })))
const nest = () => {
  const on = { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() }
  const panel = createNestPanel(root, on)
  panel.open('cage-1')
  panel.update(s)
  return { on, panel }
}

test('a happy pair is getting ready to lay', () => {
  nest()
  expect(root.textContent).toContain('Eggs in about 4 minutes')
})
test.each([
  [() => void (s.cages[0].birds[1].happiness = 30), 'Mango needs to be happier'],
  [() => void (s.cages[0].birds[0].hunger = 10), 'Pip needs food'],
  [() => void (s.cages[0].birds[0].thirst = 10), 'Pip needs water'],
  [() => void (s.cages[0].droppings = 8), 'The cage needs cleaning'],
])('an unhappy pair is told what to do', (spoil, says) => {
  spoil()
  nest()
  expect(root.textContent).toContain(says)
})
test('a lone bird needs a mate, with a way to the shop', () => {
  s.cages[0].birds.pop()
  const { on } = nest()
  expect(root.textContent).toContain('Pip needs a mate')
  button(/shop/i).click()
  expect(on.shop).toHaveBeenCalledTimes(1)
})
test('eggs show when they hatch and keep their secret', () => {
  layEggs()
  nest()
  expect(root.textContent!.match(/Hatches in about 3 minutes/g)).toHaveLength(2)
  expect(root.textContent).not.toMatch(/violet|male|rare/i)
})
test('young show their name, sex, color and when they are grown', () => {
  add({ name: 'Kiwi', grown: false, ageDays: 0, look: 'lovebird-violet', sex: 'female' })
  add({ name: 'Sunny', grown: false, ageDays: 0 })
  nest()
  expect(root.textContent).toMatch(/Kiwi, female.*Violet.*Rare color/)
  expect(root.textContent!.match(/Rare color/g)).toHaveLength(1)
  expect(root.textContent!.match(/Grown in about 5 minutes/g)).toHaveLength(2)
})
test('grown young can be sold, or move in when a place is free', () => {
  const kiwi = add({ name: 'Kiwi', sex: 'female' })
  const { on, panel } = nest()
  expect(buttons().map(label).join()).not.toMatch(/move in/i)
  button(/sell/i).click()
  expect(on.sell).toHaveBeenCalledTimes(1)
  s.cages[0].birds.splice(1, 1)
  panel.update(s)
  button(/Kiwi.*move in|move in.*Kiwi/i).click()
  expect(on.moveIn).toHaveBeenCalledWith(kiwi.id)
})
test('the nest window keeps the focus while the minutes change', () => {
  layEggs()
  const { panel } = nest()
  const back = button(/back/i)
  back.focus()
  s.cages[0].eggs[0].progress = 0.7
  panel.update(s)
  expect(root.textContent).toContain('Hatches in about 1 minute')
  expect(document.activeElement).toBe(back)
})

const table = () => {
  const on = { sellDroppings: vi.fn(), sellEgg: vi.fn((id: string) => void sellEgg(s, id)), sellBird: vi.fn(), keepBird: vi.fn(), close: vi.fn() }
  const t = createSelling(root, on)
  t.update(s)
  t.show()
  return { on, t }
}
test('selling a bird asks first', () => {
  const kiwi = add({ name: 'Kiwi' })
  const { on } = table()
  button(/Sell Kiwi/).click()
  expect(on.sellBird).not.toHaveBeenCalled()
  expect(root.textContent).toContain('Sell Kiwi for 300 coins? You cannot undo this.')
  button(/^Keep Kiwi$/).click()
  expect(on.sellBird).not.toHaveBeenCalled()
  button(/Sell Kiwi/).click()
  button(/^Yes, sell Kiwi$/).click()
  expect(on.sellBird).toHaveBeenCalledTimes(1)
  expect(on.sellBird).toHaveBeenCalledWith(kiwi.id)
})
test('birds that cannot be sold say why and have no button', () => {
  add({ name: 'Kiwi', grown: false })
  table()
  expect(root.textContent).toContain('Pip is one of your first birds and stays with you.')
  expect(root.textContent).toContain('Kiwi is still growing.')
  expect(buttons().map(label).join()).not.toMatch(/Pip|Mango|Kiwi/)
})
test('a double tap sells one egg, not two', () => {
  vi.useFakeTimers()
  layEggs()
  const { on, t } = table()
  const sellOne = () => {
    tap(buttons().find((b) => /egg/i.test(label(b)))!)
    t.update(s)
  }
  vi.advanceTimersByTime(1000)
  sellOne()
  sellOne()
  expect(on.sellEgg).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1000)
  sellOne()
  expect(on.sellEgg).toHaveBeenCalledTimes(2)
  expect(s.cages[0].eggs).toEqual([])
})

const shop = () => {
  const on = { buy: vi.fn(), takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() }
  const panel = createSupplies(root, on)
  panel.update(s)
  panel.show()
  return { on, panel }
}
test('the shop offers a mate only to a lone bird', () => {
  const { on, panel } = shop()
  expect(root.textContent).not.toMatch(/mate for/)
  s.cages[0].birds.pop()
  panel.update(s)
  expect(buttons().filter((b) => /mate for Pip/.test(label(b)))).toHaveLength(1)
  button(/mate for Pip for 400 coins/).click()
  expect(on.takeMate).toHaveBeenCalledWith('cage-1')
})
test('the neighbor offers a mate for free when money is short', () => {
  s.cages[0].birds.pop()
  s.coins = 10
  const { on } = shop()
  button(/Your neighbor has a mate for Pip. It's free./).click()
  expect(on.takeMate).toHaveBeenCalledTimes(1)
})

test('coming back tells about eggs and young', () => {
  createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() }).show({ realMs: 6 * 3_600_000, gameDays: 1.2, feederEmpty: false, bottleEmpty: false, hungry: [], thirsty: [], sick: [], bowlEmpty: false, droppings: 0, hatched: ['Plum'], hatchedIn: ['cage-1'], grown: ['Kiwi', 'Sunny'], stickers: [], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('Plum hatched')
  expect(root.textContent).toContain('Kiwi and Sunny are grown up')
})
const found = (look: string, coins = 100, species = false, all = false) => ({ type: 'sticker' as const, look, coins, species, all })
test('coming back tells about new stickers', () => {
  const away = createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() })
  const report = { realMs: 6 * 3_600_000, gameDays: 1.2, feederEmpty: false, bottleEmpty: false, hungry: [], thirsty: [], sick: [], bowlEmpty: false, droppings: 0, hatched: [], hatchedIn: [], grown: [], dogsGrown: [], pupWaits: null }
  away.show({ ...report, stickers: [found('lovebird-violet')], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('New sticker: Violet lovebird. 100 coins!')
  away.show({ ...report, stickers: [found('lovebird-violet'), found('budgie-blue', 400, true), found('african-grey', 400, true), found('macaw-scarlet')], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('4 new stickers. 1,000 coins! You have every color of budgies! You have every color of African greys!')
  away.show({ ...report, stickers: [found('lovebird-violet', 2400, true, true)], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('New sticker: Violet lovebird. 2,400 coins! Your album is full!')
  away.show({ ...report, stickers: [], dogsGrown: [], pupWaits: null })
  expect(root.textContent).not.toContain('sticker')
})
test('game over counts the birds raised', () => {
  const over = createGameOver(root, { restart: vi.fn() })
  over.update({ ...s, birdsRaised: 14 })
  expect(root.textContent).toMatch(/Birds raised\s*14/)
})
test('a hungry family is one alert, and one hungry bird is named', () => {
  add()
  add()
  for (const b of s.cages[0].birds) b.hunger = 20
  expect(alertsFor(s).map((a) => a.text)).toEqual(['Cage 1: 4 birds are hungry'])
  for (const b of s.cages[0].birds.slice(1)) b.hunger = 100
  expect(alertsFor(s)[0].text).toBe('Cage 1: Pip is hungry')
})
test('chicks that nobody has seen yet can be visited from the top bar', () => {
  const openNest = vi.fn()
  const hud = createHud(root, { openCage: vi.fn(), openNest, openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.show()
  hud.update(s, ['cage-1'])
  button(/new chicks/i).click()
  expect(openNest).toHaveBeenCalledWith('cage-1')
  hud.update(s, [])
  expect(buttons().map(label).join()).not.toMatch(/chicks/)
})
test('the cage window leads to the nest and says what is in it', () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  const panel = createCagePanel(root, on)
  panel.open('cage-1')
  layEggs()
  panel.update(s)
  button(/^Nest \(2 eggs\)$/).click()
  expect(on.nest).toHaveBeenCalledWith('cage-1')
  s.cages[0].eggs = []
  add({ grown: false })
  panel.update(s)
  button(/^Nest \(1 chick\)$/)
})

/** A finger or mouse click, unlike `.click()`, which stands for the keyboard. */
const tap = (b: Element) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
test('a second tap just after a window opens does nothing', () => {
  vi.useFakeTimers()
  vi.advanceTimersByTime(5000)
  layEggs()
  const { on } = table()
  tap(button(/Sell egg 1/))
  expect(on.sellEgg).not.toHaveBeenCalled()
  vi.advanceTimersByTime(700)
  tap(button(/Sell egg 1/))
  expect(on.sellEgg).toHaveBeenCalledTimes(1)
})
test('a double tap on a mate does not also buy what slides into its place', () => {
  vi.useFakeTimers()
  s.cages[0].birds.pop()
  const { on, panel } = shop()
  on.takeMate.mockImplementation(() => {
    takeMate(s, 'cage-1')
    panel.update(s)
  })
  vi.advanceTimersByTime(700)
  tap(button(/mate for Pip/))
  tap(button(/Buy 10 food/))
  expect(on.takeMate).toHaveBeenCalledTimes(1)
  expect(on.buy).not.toHaveBeenCalled()
  vi.advanceTimersByTime(700)
  tap(button(/Buy 10 food/))
  tap(button(/Buy 10 food/))
  expect(on.buy).toHaveBeenCalledTimes(2)
})
test.each([
  [{ name: 'Figgy' }, 'Sell Figgy first, then the shop can find one.'],
  [{ name: 'Figgy', grown: false, ageDays: 0 }, 'When Figgy is grown and sold, the shop can find one.'],
  [{ name: 'Kiwi', sex: 'female' as const }, 'Kiwi can move in.'],
  [{ name: 'Kiwi', sex: 'female' as const, grown: false, ageDays: 0 }, 'Kiwi can move in when grown.'],
])('a lone parent with young is told the way forward', (bird, says) => {
  s.cages[0].birds.pop()
  add(bird)
  nest()
  expect(root.textContent).toContain(`Pip needs a mate. ${says}`)
})
test('the keyboard keeps its place when a list changes, or goes to Close', () => {
  const kiwi = add({ name: 'Kiwi' })
  const { t } = table()
  button(/Sell Kiwi/).click()
  expect(document.activeElement).toBe(button(/^Keep Kiwi$/))
  add({ name: 'Sunny' })
  t.update(s)
  expect(document.activeElement).toBe(button(/^Keep Kiwi$/))
  s.cages[0].birds = s.cages[0].birds.filter((b) => b !== kiwi)
  t.update(s)
  expect(document.activeElement).toBe(button(/^Close$/))
})
test('a full cage that holds up the next eggs is an alert, which leads to the nest', () => {
  add()
  add()
  expect(alertsFor(s)).toEqual([])
  add()
  expect(alertsFor(s)).toEqual([{ cageId: 'cage-1', text: 'Cage 1: no room for new eggs', nest: true }])
  const openNest = vi.fn()
  const hud = createHud(root, { openCage: vi.fn(), openNest, openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.update(s)
  hud.show()
  button(/no room/).click()
  expect(openNest).toHaveBeenCalledWith('cage-1')
})
test('big news stays long enough to read before the next message', () => {
  vi.useFakeTimers()
  const toast = createToast(root)
  const shown = () => root.querySelector('.toast.on')?.textContent
  toast.show('Mango laid 2 eggs!', false, 6000)
  vi.advanceTimersByTime(300)
  toast.show('Bought 10 food.')
  expect(shown()).toBe('Mango laid 2 eggs!')
  vi.advanceTimersByTime(2500)
  expect(shown()).toBe('Bought 10 food.')
  toast.show('Bought 10 water.')
  expect(shown()).toBe('Bought 10 water.')
  vi.advanceTimersByTime(4000)
  expect(shown()).toBeUndefined()
})
test('a full cage lists every bird in the short form, so all fit at once', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  panel.open('cage-1')
  panel.update(s)
  expect(root.querySelector('.birds.many')).toBeNull()
  add()
  add({ grown: false, ageDays: 0 })
  panel.update(s)
  expect(root.querySelectorAll('.birds.many [data-bird]')).toHaveLength(4)
  expect(root.querySelectorAll('.birds.many [role=meter]')).toHaveLength(16)
})
test('a cage of five is told to sell one bird, and of six to sell two', () => {
  for (const name of ['Kiwi', 'Sunny', 'Echo']) add({ name })
  const { panel } = nest()
  expect(root.textContent).toContain('Sell one of the young to make room for more eggs')
  add({ name: 'Taco' })
  panel.update(s)
  expect(root.textContent).toContain('Sell two of the young to make room for more eggs')
})
test('the nest box says when a sick parent holds up the eggs', () => {
  const panel = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  s.cages[0].birds[0].sickDays = 0
  panel.open('cage-1')
  panel.update(s)
  expect(root.textContent).toContain('Pip is sick. Give medicine before the pair will lay.')
})
