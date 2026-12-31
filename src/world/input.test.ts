// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createInput, JOYSTICK, type Input } from './input'

let el: HTMLElement
let input: Input
const touch = (type: string, id: number, x: number, y: number, on: EventTarget = el) =>
  on.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0 }))
const key = (type: string, code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))

beforeEach(() => {
  el = document.createElement('div')
  document.body.append(el)
  Object.defineProperty(el, 'clientWidth', { value: 800 })
  input = createInput(el)
})
afterEach(() => {
  input.dispose()
  el.remove()
})

test('W and D walk forward and right', () => {
  key('keydown', 'KeyW')
  key('keydown', 'KeyD')
  expect(input.move).toEqual({ x: 1, y: 1 })
  key('keyup', 'KeyW')
  expect(input.move).toEqual({ x: 1, y: 0 })
})
test('the joystick ignores tiny movements and reaches full speed at its edge', () => {
  touch('pointerdown', 1, 100, 300)
  touch('pointermove', 1, 100 + JOYSTICK.radius * 0.08, 300)
  expect(input.move).toEqual({ x: 0, y: 0 })
  touch('pointermove', 1, 100, 300 - JOYSTICK.radius * 3)
  expect(input.move.y).toBeCloseTo(1)
})
test('one finger walks while another looks around', () => {
  touch('pointerdown', 1, 100, 300)
  touch('pointermove', 1, 100, 200)
  touch('pointerdown', 2, 600, 200)
  touch('pointermove', 2, 650, 200)
  expect(input.move.y).toBeCloseTo(1)
  expect(input.takeLook().yaw).not.toBe(0)
  expect(input.takeLook().yaw).toBe(0)
})
test.each([
  ['the finger is lost', () => touch('pointercancel', 1, 0, 0)],
  ['the finger lifts', () => touch('pointerup', 1, 0, 0)],
  ['the window loses focus', () => window.dispatchEvent(new Event('blur'))],
  ['controls are switched off', () => input.setEnabled(false)],
])('walking stops when %s', (_why, happen) => {
  touch('pointerdown', 1, 100, 300)
  touch('pointermove', 1, 100, 200)
  expect(input.move.y).toBeCloseTo(1)
  happen()
  expect(input.move).toEqual({ x: 0, y: 0 })
})
test('held keys are forgotten when the window loses focus', () => {
  key('keydown', 'KeyW')
  window.dispatchEvent(new Event('blur'))
  expect(input.move).toEqual({ x: 0, y: 0 })
})
test('E, and a tap without dragging, interact; V changes the view', () => {
  const interact = vi.fn()
  const view = vi.fn()
  input.onInteract(interact)
  input.onToggleView(view)
  key('keydown', 'KeyE')
  touch('pointerdown', 3, 600, 200)
  touch('pointerup', 3, 602, 201)
  expect(interact).toHaveBeenCalledTimes(2)
  touch('pointerdown', 4, 600, 200)
  touch('pointermove', 4, 700, 200)
  touch('pointerup', 4, 700, 200)
  expect(interact).toHaveBeenCalledTimes(2)
  key('keydown', 'KeyV')
  expect(view).toHaveBeenCalledTimes(1)
})
test('nothing happens while controls are off', () => {
  const interact = vi.fn()
  input.onInteract(interact)
  input.setEnabled(false)
  key('keydown', 'KeyE')
  key('keydown', 'KeyW')
  expect(interact).not.toHaveBeenCalled()
  expect(input.move).toEqual({ x: 0, y: 0 })
})
const mouse = (type: string, x: number, y: number) =>
  el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 9, clientX: x, clientY: y, pointerType: 'mouse', button: 0 }))
const watch = () => {
  const [shoot, interact] = [vi.fn(), vi.fn()]
  input.onShoot(shoot)
  input.onInteract(interact)
  return { shoot, interact }
}
const click = () => {
  mouse('pointerdown', 400, 200)
  mouse('pointerup', 400, 200)
}
test('space and a click shoot, but only while there is a fox', () => {
  const { shoot, interact } = watch()
  key('keydown', 'Space')
  click()
  expect(shoot).not.toHaveBeenCalled()
  expect(interact).toHaveBeenCalledTimes(1)
  input.setShooting(true)
  key('keydown', 'Space')
  click()
  expect(shoot).toHaveBeenCalledTimes(2)
  expect(interact).toHaveBeenCalledTimes(1)
  key('keydown', 'KeyE')
  expect(interact).toHaveBeenCalledTimes(2)
  input.setShooting(false)
  click()
  expect(shoot).toHaveBeenCalledTimes(2)
})
test('turning the view does not shoot, and neither does a finger on the garden', () => {
  const { shoot } = watch()
  input.setShooting(true)
  mouse('pointerdown', 400, 200)
  mouse('pointermove', 440, 200)
  mouse('pointerup', 440, 200)
  touch('pointerdown', 2, 600, 200)
  touch('pointerup', 2, 600, 200)
  expect(shoot).not.toHaveBeenCalled()
  input.setEnabled(false)
  key('keydown', 'Space')
  expect(shoot).not.toHaveBeenCalled()
})
test('holding space shoots once and never presses a button, even when the fox leaves meanwhile', () => {
  const { shoot } = watch()
  input.setShooting(true)
  const press = (type: string, repeat = false) => {
    const e = new KeyboardEvent(type, { code: 'Space', repeat, cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }
  expect(press('keydown')).toBe(true)
  expect(press('keydown', true)).toBe(true)
  input.setShooting(false)
  expect(press('keydown', true)).toBe(true)
  expect(press('keyup')).toBe(true)
  expect(press('keydown')).toBe(false)
  expect(shoot).toHaveBeenCalledTimes(1)
})
test('a tap says where it was, a key does not', () => {
  const interact = vi.fn()
  input.onInteract(interact)
  touch('pointerdown', 1, 600, 200)
  touch('pointerup', 1, 603, 202)
  expect(interact).toHaveBeenLastCalledWith({ x: 603, y: 202 })
  key('keydown', 'KeyE')
  expect(interact).toHaveBeenLastCalledWith(undefined)
})
