// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { birdAt, createPetting } from './petting'

/** Six birds on two perches, 70 pixels apart. */
const SIX = Array.from({ length: 6 }, (_, i) => ({ id: `bird-${i + 1}`, head: { x: 100 + (i % 3) * 70, y: 80 + Math.floor(i / 3) * 110 }, body: { x: 100 + (i % 3) * 70, y: 110 + Math.floor(i / 3) * 110 } }))

test('a touch is for the nearest bird', () => {
  for (const b of SIX) {
    expect(birdAt(b.head, SIX)).toBe(b.id)
    expect(birdAt({ x: b.body.x + 12, y: b.body.y + 8 }, SIX)).toBe(b.id)
  }
  expect(birdAt({ x: 133, y: 90 }, SIX)).toBe('bird-1')
  expect(birdAt({ x: 137, y: 90 }, SIX)).toBe('bird-2')
})
test('a touch beside the birds is for nobody', () => {
  expect(birdAt({ x: 40, y: 90 }, SIX)).toBeNull()
  expect(birdAt({ x: 100, y: 20 }, SIX)).toBeNull()
  expect(birdAt({ x: 100, y: 90 }, [])).toBeNull()
})
test('a tall bird can be touched anywhere from head to body', () => {
  const macaw = { id: 'bird-9', head: { x: 200, y: 40 }, body: { x: 210, y: 180 } }
  expect(birdAt({ x: 200, y: 110 }, [macaw])).toBe('bird-9')
  expect(birdAt({ x: 215, y: 220 }, [macaw])).toBe('bird-9')
})

let canvas: HTMLCanvasElement
let root: HTMLElement
beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<canvas></canvas><div id="ui"></div>'
  canvas = document.querySelector('canvas')!
  root = document.querySelector('#ui')!
})
afterEach(() => vi.useRealTimers())
const fire = (type: string, id: number, x: number, y: number, button = 0) => canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, button, bubbles: true }), { pointerId: id }))
const setUp = (on = true) => {
  const pet = vi.fn()
  const p = createPetting(canvas, root, { pet })
  p.setOn(on)
  return { pet, p }
}
const hearts = () => root.querySelectorAll('.heart')

test('a touch or a click pets, a drag does not', () => {
  const { pet } = setUp()
  fire('pointerdown', 1, 50, 60)
  fire('pointermove', 1, 54, 63)
  fire('pointerup', 1, 54, 63)
  expect(pet).toHaveBeenCalledWith({ x: 54, y: 63 })
  fire('pointerdown', 1, 50, 60)
  fire('pointermove', 1, 90, 60)
  fire('pointermove', 1, 50, 60)
  fire('pointerup', 1, 50, 60)
  fire('pointerdown', 1, 50, 60)
  fire('pointercancel', 1, 50, 60)
  fire('pointerup', 1, 50, 60)
  fire('pointerdown', 1, 50, 60, 2)
  fire('pointerup', 1, 50, 60, 2)
  expect(pet).toHaveBeenCalledTimes(1)
})
test('two fingers, or a touch while it is off, do nothing', () => {
  const { pet, p } = setUp()
  fire('pointerdown', 1, 50, 60)
  fire('pointerdown', 2, 150, 60)
  fire('pointerup', 1, 50, 60)
  fire('pointerup', 2, 150, 60)
  p.setOn(false)
  fire('pointerdown', 1, 50, 60)
  fire('pointerup', 1, 50, 60)
  // The window closed while the finger was down.
  p.setOn(true)
  fire('pointerdown', 1, 50, 60)
  p.setOn(false)
  p.setOn(true)
  fire('pointerup', 1, 50, 60)
  expect(pet).not.toHaveBeenCalled()
  fire('pointerdown', 3, 50, 60)
  fire('pointerup', 3, 50, 60)
  expect(pet).toHaveBeenCalledTimes(1)
})
test('a heart rises and goes, and there are never more than four', () => {
  const { p } = setUp()
  p.heart({ x: 100, y: 80 })
  const [first] = hearts()
  expect((first as HTMLElement).style.left).toBe('100px')
  expect(first.getAttribute('aria-hidden')).toBe('true')
  for (let i = 0; i < 4; i++) p.heart({ x: i, y: 0 })
  expect(hearts()).toHaveLength(4)
  expect(first.isConnected).toBe(false)
  vi.advanceTimersByTime(900)
  expect(hearts()).toHaveLength(0)
})
