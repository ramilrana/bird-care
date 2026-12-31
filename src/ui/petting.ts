import { h } from './dom'

export interface Point {
  x: number
  y: number
}
/** Pixels around a bird in which a touch is still meant for it. */
const REACH = 48
/** A finger that moved farther than this was not petting. */
const TAP_PIXELS = 10
const HEART_MS = 900
const MOST_HEARTS = 4

/** How far a touch is from the line between two places. */
function distance(p: Point, a: Point, b: Point) {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  const t = long ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
/** The bird that a touch is for, or null when it is for none. Places are in pixels on the page. */
export function birdAt(tap: Point, birds: { id: string; head: Point; body: Point }[], reach = REACH): string | null {
  let best: string | null = null
  let least = reach
  for (const b of birds) {
    const far = distance(tap, b.head, b.body)
    if (far > least) continue
    least = far
    best = b.id
  }
  return best
}

/** Touches on the picture of the birds, and the hearts that rise from them. */
export function createPetting(canvas: HTMLElement, root: HTMLElement, { pet }: { pet(at: Point): void }) {
  let isOn = false
  let finger: { id: number; x: number; y: number } | null = null
  /** Fingers on the picture now. With two of them, neither is petting. */
  const down = new Set<number>()
  const hearts: { el: HTMLElement; timer: ReturnType<typeof setTimeout> }[] = []

  canvas.addEventListener('pointerdown', (e) => {
    down.add(e.pointerId)
    finger = isOn && down.size === 1 && e.button <= 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
  })
  canvas.addEventListener('pointermove', (e) => {
    if (finger?.id === e.pointerId && Math.hypot(e.clientX - finger.x, e.clientY - finger.y) >= TAP_PIXELS) finger = null
  })
  // A finger may be lifted over a window, so this is heard on the whole page.
  addEventListener('pointerup', (e) => {
    down.delete(e.pointerId)
    if (finger?.id !== e.pointerId) return
    finger = null
    pet({ x: e.clientX, y: e.clientY })
  })
  addEventListener('pointercancel', (e) => {
    down.delete(e.pointerId)
    if (finger?.id === e.pointerId) finger = null
  })
  const drop = () => {
    const old = hearts.shift()
    if (!old) return
    clearTimeout(old.timer)
    old.el.remove()
  }
  return {
    setOn(on: boolean) {
      isOn = on
      if (!on) finger = null
    },
    heart(at: Point) {
      while (hearts.length >= MOST_HEARTS) drop()
      const el = h('div', { class: 'heart', 'aria-hidden': 'true' }, '\u2665\uFE0E')
      el.style.left = `${at.x}px`
      el.style.top = `${at.y}px`
      root.prepend(el)
      hearts.push({ el, timer: setTimeout(drop, HEART_MS) })
    },
  }
}
