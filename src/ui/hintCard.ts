import type { Hint } from '../sim/hints'
import { button, h, setText } from './dom'

export interface HintCardEvents {
  go(hint: Hint): void
  keep(birdId: string): void
  /** Not now. */
  later(key: string): void
}
/** After the question on the card changed, a second tap meant for the one before is not taken for this one. */
const QUIET_MS = 500
/** One card with the best thing to do now, where the first-day guide was. */
export function createHintCard(root: HTMLElement, on: HintCardEvents) {
  let now: Hint | null = null
  const text = h('p', { role: 'status' })
  const go = button('Show me', () => now && on.go(now), 'main')
  const keep = button('Keep', () => now?.keep && on.keep(now.keep), 'quiet')
  const later = button('Not now', () => now && on.later(now.key), 'quiet')
  const el = h('div', { class: 'guide hint' }, h('div', {}, h('span', { class: 'note' }, 'Best thing to do now'), text), keep, later, go)
  el.hidden = true
  let quietUntil = 0
  // Clicks without a count come from the keyboard, which cannot land on the wrong button.
  el.addEventListener('click', (e) => e.detail > 0 && Date.now() < quietUntil && e.stopPropagation(), true)
  root.append(el)
  return {
    update(hint: Hint | null) {
      if (hint && hint.key !== now?.key) quietUntil = Date.now() + QUIET_MS
      now = hint
      el.hidden = !hint
      if (!hint) return
      setText(text, hint.text)
      go.hidden = !hint.go
      keep.hidden = !hint.keep
      later.hidden = hint.urgent || !!hint.keep
    },
  }
}
