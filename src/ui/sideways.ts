import { button, h } from './dom'

/** Tablets are big enough to play either way; phones are not. */
const PHONE = 600
export const isPhone = (d: { touch: boolean; width: number; height: number }) => d.touch && Math.min(d.width, d.height) < PHONE
export const needsTurning = (d: { touch: boolean; width: number; height: number }) => isPhone(d) && d.height > d.width

export function createSideways(root: HTMLElement, o: { canTurn: boolean; turn(): void }) {
  const el = h(
    'div',
    { class: 'sideways', role: 'dialog', 'aria-label': 'Turn your phone' },
    h('div', { class: 'phone', 'aria-hidden': 'true' }),
    h('h2', {}, 'Turn your phone sideways'),
    h('p', {}, 'Your birds are safe while you do.'),
    ...(o.canTurn ? [button('Turn the screen for me', o.turn, 'main')] : []),
    h('p', { class: 'note' }, 'If nothing turns, switch on auto-rotate in your phone settings.'),
  )
  el.hidden = true
  root.append(el)
  return { el, show: () => void (el.hidden = false), hide: () => void (el.hidden = true) }
}
