// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { createInstall } from '../offline/install'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import { createCagePanel } from './cagePanel'
import { createChoose } from './choose'
import { createHud } from './hud'
import { createLoading } from './loading'
import { createNamesPanel } from './namesPanel'
import { createSettings } from './settings'
import { createStart } from './start'

let root: HTMLElement
let s: GameState
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
})
const button = (name: RegExp) => {
  const all = [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const input = () => [...root.querySelectorAll('input')].find((i) => !i.closest('[hidden]') && i.type === 'text')!
const type = (text: string) => {
  input().value = text
  input().dispatchEvent(new Event('input', { bubbles: true }))
}

test('the loading screen fills up, tells a fact, and goes away', () => {
  const loading = createLoading(root, 'Parrots need company.')
  const bar = root.querySelector('[role=progressbar]')!
  loading.step(1, 4)
  expect(bar.getAttribute('aria-valuenow')).toBe('25')
  loading.step(4, 4)
  expect(bar.getAttribute('aria-valuenow')).toBe('100')
  expect(root.textContent).toContain('Parrots need company.')
  loading.close()
  expect(root.querySelector('[role=progressbar]')).toBeNull()
})
test('a new player gives a name before starting', () => {
  const start = vi.fn()
  createChoose(root, { start, preview: vi.fn() }, '').show()
  type('   ')
  button(/^Start/).click()
  expect(start).not.toHaveBeenCalled()
  expect(root.textContent).toContain('Type your name first')
  expect(document.activeElement).toBe(input())
  type('  Ana ')
  button(/^Start/).click()
  expect(start).toHaveBeenCalledWith('girl', 'third', 'Ana')
})
const start = () => {
  const on = { play: vi.fn() }
  const panel = createStart(root, on)
  panel.update(s)
  panel.show()
  return on
}
test('a returning player is greeted by name and carries on', () => {
  Object.assign(s, { playerName: 'Ana', day: 7.4, coins: 725 })
  const on = start()
  expect(root.textContent).toContain('Welcome back, Ana')
  expect(root.textContent).toContain('Day 8, 2 birds, 725 coins')
  button(/^Continue$/).click()
  expect(on.play).toHaveBeenCalledWith('Ana')
})
test('a game from before names asks for one once', () => {
  const on = start()
  button(/^Continue$/).click()
  expect(on.play).not.toHaveBeenCalled()
  type('Leo')
  button(/^Continue$/).click()
  expect(on.play).toHaveBeenCalledWith('Leo')
})
test('a saved game can only be continued from the first window', () => {
  s.playerName = 'Ana'
  start()
  expect([...root.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => b.textContent)).toEqual(['Continue'])
})
test('starting over is in the settings, says what is lost, and asks first', () => {
  const on = { quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() }
  createSettings(root, on, 'low').show()
  button(/^Start over$/).click()
  expect(on.restart).not.toHaveBeenCalled()
  expect(root.textContent).toContain('all your birds')
  expect(document.activeElement).toBe(button(/^Keep playing$/))
  button(/^Yes, start over$/).click()
  expect(on.restart).toHaveBeenCalledOnce()
})
test('settings bring the full screen back, where the device can', () => {
  const on = { quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() }
  createSettings(root, on, 'low', undefined, true).show()
  button(/^Full screen$/).click()
  expect(on.fullScreen).toHaveBeenCalledOnce()
  root.replaceChildren()
  createSettings(root, on, 'low').show()
  expect(root.textContent).not.toContain('Full screen')
})
test('a player name is shown as text, never as page code', () => {
  s.playerName = '<b>x</b>'
  start()
  expect(root.querySelector('h1 b')).toBeNull()
  expect(root.textContent).toContain('<b>x</b>')
})
test('birds are renamed one at a time, and typing survives changes in the cage', () => {
  const on = { rename: vi.fn(() => true), move: vi.fn(), back: vi.fn(), close: vi.fn() }
  const panel = createNamesPanel(root, on)
  panel.open('cage-1')
  panel.update(s)
  button(/Rename Pip/).click()
  expect(input().value).toBe('Pip')
  expect(document.activeElement).toBe(input())
  type('Rio')
  s.cages[0].birds[1].hunger = 50
  panel.update(s)
  expect(input().value).toBe('Rio')
  button(/^Save$/).click()
  expect(on.rename).toHaveBeenCalledWith('bird-1', 'Rio')
  expect(input()).toBeUndefined()
})
test('a refused name stays open to be changed', () => {
  const panel = createNamesPanel(root, { rename: () => false, move: vi.fn(), back: vi.fn(), close: vi.fn() })
  panel.open('cage-1')
  panel.update(s)
  button(/Rename Pip/).click()
  type('Mango')
  button(/^Save$/).click()
  expect(input().value).toBe('Mango')
})
test('the cage says how many birds it holds and how many fit', () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  const panel = createCagePanel(root, on)
  panel.open('cage-1')
  s.cages[0].eggs = [{ id: 'egg-1', sex: 'male', look: 'lovebird-green', progress: 0 }]
  panel.update(s)
  expect(root.textContent).toContain('3 of 6 birds and eggs')
  button(/^Names$/).click()
  expect(on.names).toHaveBeenCalledWith('cage-1')
})
test('a save file can be made, and loading one asks first', async () => {
  const on = { quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() }
  createSettings(root, on, 'low').show()
  button(/^Save to a file$/).click()
  expect(on.saveFile).toHaveBeenCalledTimes(1)
  const pick = root.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(pick, 'files', { value: [new File(['hello'], 'birds.json')] })
  pick.dispatchEvent(new Event('change'))
  expect(on.loadFile).not.toHaveBeenCalled()
  expect(root.textContent).toContain('This replaces your saved game')
  button(/^Yes, load it$/).click()
  await vi.waitFor(() => expect(on.loadFile).toHaveBeenCalledWith('hello'))
})
const enter = (over: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...over })
  input().dispatchEvent(e)
  return e
}
test('Enter saves a name without pressing the button that gets the focus next', () => {
  const on = { rename: vi.fn(() => true), move: vi.fn(), back: vi.fn(), close: vi.fn() }
  const panel = createNamesPanel(root, on)
  panel.open('cage-1')
  panel.update(s)
  button(/Rename Pip/).click()
  type('Rio')
  expect(enter({ isComposing: true }).defaultPrevented).toBe(false)
  expect(on.rename).not.toHaveBeenCalled()
  expect(enter().defaultPrevented).toBe(true)
  expect(on.rename).toHaveBeenCalledTimes(1)
})
test('questions about the saved game are brought into view, and closed when settings open again', () => {
  const seen = vi.fn()
  Element.prototype.scrollIntoView = seen
  const panel = createSettings(root, { quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() }, 'low')
  panel.show()
  const pick = root.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(pick, 'files', { value: [new File(['x'], 'a.json')] })
  pick.dispatchEvent(new Event('change'))
  expect(seen).toHaveBeenCalled()
  expect(document.activeElement).toBe(button(/^Keep my game$/))
  panel.hide()
  panel.show()
  expect([...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent)).not.toContain('Yes, load it')
})
test('a huge file is refused without being read', async () => {
  const loadFile = vi.fn()
  createSettings(root, { quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile, close: vi.fn() }, 'low').show()
  const pick = root.querySelector<HTMLInputElement>('input[type=file]')!
  const text = vi.fn()
  Object.defineProperty(pick, 'files', { value: [{ size: 5e9, text }] })
  pick.dispatchEvent(new Event('change'))
  button(/^Yes, load it$/).click()
  await vi.waitFor(() => expect(loadFile).toHaveBeenCalledWith(''))
  expect(text).not.toHaveBeenCalled()
})
test('the name of the player stands in the top bar', () => {
  s.playerName = 'Ana'
  const hud = createHud(root, { openCage: vi.fn(), openNest: vi.fn(), openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.update(s)
  hud.show()
  expect(root.querySelector('.status')!.textContent).toContain('Ana')
})

// --- Installing from the first screens
const phone = (installed = false) => {
  const page = new EventTarget()
  const install = createInstall(page, { agent: 'Android', installed, touchPoints: 5 })
  const prompt = vi.fn(async () => ({ outcome: 'accepted' }))
  return { install, prompt, offer: () => page.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })) }
}
const offers = () => [...root.querySelectorAll('button')].filter((b) => !b.hidden && b.textContent === 'Install the game')
test.each(['a new player', 'someone who comes back'])('%s can install the game from the first screen, once the phone allows it', async (who) => {
  const { install, prompt, offer } = phone()
  const play = vi.fn()
  const window = who === 'a new player' ? createChoose(root, { start: play, preview: vi.fn() }, 'Ana', install) : createStart(root, { play }, install)
  window.show()
  expect(offers()).toHaveLength(0)
  offer()
  expect(offers()).toHaveLength(1)
  offers()[0].click()
  await Promise.resolve()
  expect(prompt).toHaveBeenCalledOnce()
  expect(play).not.toHaveBeenCalled()
  expect(offers()).toHaveLength(0)
})
test('an installed game does not offer it', () => {
  const { install, offer } = phone(true)
  createStart(root, { play: vi.fn() }, install).show()
  offer()
  expect(offers()).toHaveLength(0)
})

test('when Install appears under a finger, that tap does nothing, and the keyboard goes back to the main button', async () => {
  vi.useFakeTimers()
  const { install, prompt, offer } = phone()
  const play = vi.fn()
  createChoose(root, { start: play, preview: vi.fn() }, 'Ana', install).show()
  vi.advanceTimersByTime(1000)
  offer()
  const tap = (b: HTMLElement) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  tap(offers()[0])
  tap(button(/^Start with/))
  expect(prompt).not.toHaveBeenCalled()
  expect(play).not.toHaveBeenCalled()
  vi.advanceTimersByTime(600)
  offers()[0].focus()
  tap(offers()[0])
  expect(prompt).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(button(/^Start with/))
  vi.useRealTimers()
})
