import { homeName } from '../sim/cages'
import { CONFIG } from '../sim/config'
import type { GameState } from '../sim/types'
import { button, h, setText } from './dom'

export interface FoxAlertEvents {
  /** Leave the window, to go to the fox. */
  go(): void
  shoot(): void
}
const clock = (days: number) => {
  const s = Math.max(1, Math.ceil((days * CONFIG.dayMs) / 1000 - 1e-6))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The countdown over everything, and what is needed for aiming. */
export function createFoxAlert(root: HTMLElement, on: FoxAlertEvents) {
  const arrow = h('i', { class: 'arrow', 'aria-hidden': 'true' })
  const text = h('span')
  const bar = button('', on.go, 'alert')
  bar.append(arrow, text)
  const aim = h('i', { class: 'aim', 'aria-hidden': 'true' })
  const shoot = h('button', { type: 'button', class: 'button main round shoot' }, 'Shoot')
  // On the way down, not up: the other thumb may be busy walking, and speed matters.
  shoot.addEventListener('pointerdown', on.shoot)
  // A keyboard or a screen reader presses it without a pointer.
  shoot.addEventListener('click', (e) => {
    if (e.detail === 0) on.shoot()
  })
  const el = h('div', { class: 'fox' }, bar, aim, shoot)
  el.hidden = true
  root.append(el)
  return {
    /** `angle` is to the right of straight ahead. `free` when no window is open. */
    update(visit: GameState['fox']['visit'], angle: number, free: boolean) {
      el.hidden = !visit
      if (!visit) return
      const news = visit.left === null ? `The fox is coming to ${homeName(visit.cageId)}!` : `Fox at ${homeName(visit.cageId)}!`
      const label = `${news} Go to it`
      if (bar.getAttribute('aria-label') !== label) bar.setAttribute('aria-label', label)
      setText(text, visit.left === null ? news : `${news} ${clock(visit.left)}`)
      arrow.style.transform = `rotate(${Math.round((angle * 180) / Math.PI)}deg)`
      aim.hidden = shoot.hidden = !free
    },
  }
}
