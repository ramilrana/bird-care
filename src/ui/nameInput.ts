import { cleanName, NAME_LENGTH } from '../sim/names'
import { h, setText } from './dom'

/** A box for a name. `take` returns the tidied name, or asks for one and returns ''. */
export function nameInput(label: string, value: string, enter: () => void) {
  const box = h('input', { type: 'text', maxlength: String(NAME_LENGTH * 2), autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' })
  box.value = value
  const problem = h('span', { class: 'warning', role: 'alert' })
  box.addEventListener('input', () => setText(problem, ''))
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return
    // Otherwise the rest of this key press lands on whatever gets the focus next.
    e.preventDefault()
    enter()
  })
  return {
    el: h('label', { class: 'name' }, h('span', {}, label), box, problem),
    box,
    take(ask: string) {
      const name = cleanName(box.value)
      if (!name) {
        setText(problem, ask)
        box.focus()
      }
      return name
    },
  }
}
