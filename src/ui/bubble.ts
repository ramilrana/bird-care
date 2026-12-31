import { h, setText } from './dom'

const SHOWN_MS = 4000
/** Pixels between the bird's head and the bubble. */
const GAP = 12
export interface Free {
  left: number
  right: number
  top: number
  bottom: number
}
const within = (x: number, least: number, most: number) => Math.max(least, Math.min(most, x))

/** What one bird says, over its head. */
export function createBubble(root: HTMLElement) {
  const el = h('div', { class: 'bubble', role: 'status' })
  el.hidden = true
  root.prepend(el)
  let showing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let size = { wide: 0, high: 0 }
  const hide = () => {
    showing = false
    el.hidden = true
    clearTimeout(timer)
  }
  return {
    get showing() {
      return showing
    },
    hide,
    say(text: string) {
      hide()
      setText(el, text)
      showing = true
      // Measured once: asking for each picture would cost a slow phone too much.
      el.hidden = false
      size = { wide: el.offsetWidth, high: el.offsetHeight }
      el.hidden = true
      timer = setTimeout(hide, SHOWN_MS)
    },
    /** `at` is the top of the head on the screen, or null when it cannot be seen. `free` is the part of the screen without windows. */
    place(at: { x: number; y: number } | null, free: Free) {
      el.hidden = !showing || !at
      if (!showing || !at) return
      const { wide, high } = size
      let [left, top, side] = [at.x - wide / 2, at.y - GAP - high, 'over']
      if (top < free.top) {
        // Beside the head, or under it when neither side has room.
        top = at.y - high / 2
        if (at.x + GAP + wide <= free.right) [left, side] = [at.x + GAP, 'right']
        else if (at.x - GAP - wide >= free.left) [left, side] = [at.x - GAP - wide, 'left']
        else [top, side] = [at.y + GAP, 'under']
      }
      el.dataset.side = side
      left = within(left, free.left, free.right - wide)
      el.style.transform = `translate(${left}px, ${within(top, free.top, free.bottom - high)}px)`
      // The tail points at the head, also when the bubble had to move aside.
      el.style.setProperty('--tail', `${within(at.x - left, 14, wide - 14)}px`)
    },
  }
}
