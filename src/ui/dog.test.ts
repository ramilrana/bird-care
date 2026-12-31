// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import type { Dog, GameState } from '../sim/types'
import { createAwaySummary } from './awaySummary'
import { createDogPanel } from './dogPanel'
import { alertsFor, createHud } from './hud'
import { createSupplies } from './supplies'

let root: HTMLElement
let s: GameState
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
})
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent ?? ''
const labels = () => [...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map(nameOf)
const button = (name: RegExp) => {
  const all = [...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]') && name.test(nameOf(b)))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const buddy = (more: Partial<Dog> = {}): Dog => ({ id: 'dog-90', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 100, kept: false, ...more })
const bella = (more: Partial<Dog> = {}) => buddy({ id: 'dog-91', name: 'Bella', sex: 'female', ...more })
const coco = (more: Partial<Dog> = {}) => buddy({ id: 'dog-92', name: 'Coco', sex: 'female', born: true, ageDays: 8, ...more })

test('the shop offers the dogs that are missing, and bones only once there is one', () => {
  const on = { buy: vi.fn(), takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() }
  const shop = createSupplies(root, on)
  shop.update(s)
  shop.show()
  expect(labels().join()).not.toMatch(/bones/)
  expect(root.textContent).toContain('Chases the fox away')
  button(/^Buy a male dog for 4,000 coins/).click()
  button(/^Buy a female dog for 4,000 coins/).click()
  expect(on.buyDog.mock.calls).toEqual([['male'], ['female']])
  s.dogs = [buddy()]
  shop.update(s)
  expect(labels().join()).not.toMatch(/a male dog/)
  expect(root.textContent).toContain('She and Buddy can have a pup')
  button(/^Buy 5 bones for 30 coins/).click()
  expect(on.buy).toHaveBeenCalledWith('bones')
  s.dogs = [buddy(), bella()]
  shop.update(s)
  expect(labels().join()).not.toMatch(/dog for/)
  // With one that was born here there is no room for a pup.
  s.dogs = [buddy(), coco()]
  shop.update(s)
  expect(root.textContent).not.toContain('can have a pup')
})
test('a hungry dog is in the alerts, and tapping that opens the window', () => {
  const openDog = vi.fn()
  s.dogs = [buddy({ food: 41 })]
  expect(alertsFor(s)).toEqual([])
  s.dogs[0].food = 39
  expect(alertsFor(s)).toMatchObject([{ text: 'Your dog Buddy is hungry', dog: true }])
  s.dogs.push(bella({ food: 5 }))
  expect(alertsFor(s)).toMatchObject([{ text: '2 dogs are hungry', dog: true }])
  const hud = createHud(root, { openCage: vi.fn(), openNest: vi.fn(), openDog, openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.update(s)
  hud.show()
  button(/dogs are hungry/).click()
  expect(openDog).toHaveBeenCalledOnce()
})
const setUp = (...dogs: Dog[]) => {
  const on = { fill: vi.fn(), shop: vi.fn(), rename: vi.fn(() => true), sell: vi.fn(), keep: vi.fn(), pet: vi.fn(), editing: vi.fn(), close: vi.fn() }
  const panel = createDogPanel(root, on)
  s.dogs = dogs
  s.bowl = 2.3
  s.stock.bones = 3
  panel.update(s)
  panel.show()
  return { on, panel }
}
test('the window shows each dog, and fills the one bowl', () => {
  const { on, panel } = setUp(buddy({ food: 80.4 }), bella(), coco())
  expect([...root.querySelectorAll('[role=meter]')].map((m) => [m.getAttribute('aria-label'), m.getAttribute('aria-valuenow')])).toEqual([['Buddy food', '80'], ['Bella food', '100'], ['Coco food', '100'], ['Coco growing', '33']])
  expect(root.textContent).toContain('3 of 10 bones in the bowl')
  expect(root.textContent).toContain('ready to chase the fox')
  expect(root.textContent).toContain('Three dogs are a full house. When Coco is grown and has a new home, there can be a new pup.')
  expect(root.textContent).toMatch(/Coco, female pup/)
  expect(root.textContent).toContain('Grown in about 40 minutes of play')
  expect(labels()).not.toContain('Sell Coco for 1,500 coins')
  button(/^Fill the bowl \(3 bones\)/).click()
  expect(on.fill).toHaveBeenCalledOnce()
  for (const d of s.dogs) d.food = 20
  s.stock.bones = 0
  panel.update(s)
  expect(root.textContent).toContain('too hungry to chase the fox')
  button(/^Buy bones at the shop/).click()
  expect(on.shop).toHaveBeenCalledOnce()
})
test('it says what a pup is waiting for', () => {
  const { panel } = setUp(buddy())
  expect(root.textContent).toContain('A female dog from the shop can join Buddy')
  s.dogs = [buddy(), bella()]
  panel.update(s)
  expect(root.textContent).toContain('Buddy and Bella are happy together. A pup may come soon!')
  s.dogs[0].food = 50
  panel.update(s)
  expect(root.textContent).toContain('A pup can come when Buddy and Bella have eaten well')
  s.dogs = [coco({ ageDays: 24 })]
  panel.update(s)
  expect(root.textContent).toContain('A male and a female dog from the shop can have a pup')
})
test('selling asks first, with the safe answer under the keyboard', () => {
  const { on } = setUp(buddy(), bella(), coco({ ageDays: 24 }))
  button(/^Sell Bella for 2,000 coins$/).click()
  expect(on.sell).not.toHaveBeenCalled()
  expect(root.textContent).toContain('Sell Bella for 2,000 coins? You cannot get her back.')
  expect(nameOf(document.activeElement!)).toBe('Keep Bella')
  button(/^Keep Bella$/).click()
  expect(on.sell).not.toHaveBeenCalled()
  expect(on.keep).not.toHaveBeenCalled()
  button(/^Sell Coco for 1,500 coins$/).click()
  button(/^Yes, sell Coco$/).click()
  expect(on.sell).toHaveBeenCalledWith('dog-92')
  button(/^Sell Coco for 1,500 coins$/).click()
  button(/^Keep Coco$/).click()
  // One that grew up here is then not asked about again.
  expect(on.keep).toHaveBeenCalledWith('dog-92')
})
test('a name is changed in place, while time stands still', () => {
  const { on, panel } = setUp(buddy(), bella())
  button(/^Rename Bella$/).click()
  expect(on.editing).toHaveBeenLastCalledWith(true)
  const box = root.querySelector('input')!
  expect(document.activeElement).toBe(box)
  box.value = 'Nana'
  s.dogs[0].food = 70
  panel.update(s)
  expect(root.querySelector('input')).toBe(box)
  button(/^Save$/).click()
  expect(on.rename).toHaveBeenCalledWith('dog-91', 'Nana')
  expect(on.editing).toHaveBeenLastCalledWith(false)
  expect(root.querySelector('input')).toBeNull()
  button(/^Rename Buddy$/).click()
  on.rename.mockReturnValueOnce(false)
  button(/^Save$/).click()
  // A name that is taken is asked again.
  expect(root.querySelector('input')).not.toBeNull()
  panel.hide()
  expect(on.editing).toHaveBeenLastCalledWith(false)
  panel.show()
  panel.update(s)
  expect(root.querySelector('input')).toBeNull()
})
test('without touch or mouse each dog has a Pet button', () => {
  const { on } = setUp(buddy(), coco())
  button(/^Pet Coco$/).click()
  expect(on.pet).toHaveBeenCalledWith('dog-92')
})
test('nothing is made again while only numbers change, and the window copes when all dogs are gone', () => {
  const { panel } = setUp(buddy(), bella())
  const before = [...root.querySelectorAll('.dog *')].filter((e) => e.children.length === 0)
  s.dogs[0].food = 63
  panel.update(s)
  expect([...root.querySelectorAll('.dog *')].filter((e) => e.children.length === 0)).toEqual(before)
  s.dogs = []
  expect(() => panel.update(s)).not.toThrow()
})
test('the return summary tells about the bowl and a pup that grew up', () => {
  const summary = createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() })
  summary.show({ realMs: 3_600_000, gameDays: 0.2, feederEmpty: false, bottleEmpty: false, hungry: [], thirsty: [], sick: [], bowlEmpty: true, droppings: 0, hatched: [], hatchedIn: [], grown: [], stickers: [], dogsGrown: ['Coco'], pupWaits: null })
  expect(root.textContent).toContain('The dog bowl is empty.')
  expect(root.textContent).toContain('Your dog Coco is grown up')
})

test('the full house names the one that can go, never a parent', () => {
  setUp(buddy(), bella(), coco({ ageDays: 24 }))
  expect(root.textContent).toContain('When Coco has a new home, there can be a new pup')
})
test('a pup that is hungry waits, and the window and the summary say so', () => {
  setUp(buddy(), bella(), coco({ food: 30 }))
  expect(root.textContent).toContain('Grows again after a bone')
  const summary = createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() })
  summary.show({ realMs: 3_600_000, gameDays: 0.2, feederEmpty: false, bottleEmpty: false, hungry: [], thirsty: [], sick: [], bowlEmpty: true, droppings: 0, hatched: [], hatchedIn: [], grown: [], stickers: [], dogsGrown: [], pupWaits: 'Coco' })
  expect(root.textContent).toContain('The dog bowl is empty. Coco grows again when there are bones.')
})
test('one thing is asked at a time, and the keyboard goes back to the same dog', () => {
  const { on } = setUp(buddy(), bella())
  button(/^Rename Buddy$/).click()
  button(/^Sell Bella/).click()
  expect(root.querySelector('input')).toBeNull()
  expect(on.editing).toHaveBeenLastCalledWith(false)
  expect(nameOf(document.activeElement!)).toBe('Keep Bella')
  button(/^Keep Bella$/).click()
  expect(nameOf(document.activeElement!)).toMatch(/^Sell Bella/)
  button(/^Rename Bella$/).click()
  button(/^Cancel$/).click()
  expect(nameOf(document.activeElement!)).toBe('Rename Bella')
})
test('a pup alone is spoken of as one', () => {
  setUp(coco())
  expect(root.textContent).toContain('Coco is too small to chase the fox')
})
