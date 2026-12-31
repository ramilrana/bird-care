import { button, h } from './dom'

/** Things the player must not miss. Each stays until it is dismissed. */
export function createNotices(root: HTMLElement) {
  const el = h('div', { class: 'notices', 'aria-live': 'assertive' })
  root.append(el)
  const showing = new Set<string>()
  return {
    add(text: string) {
      if (showing.has(text)) return
      showing.add(text)
      const row = h('div', { class: 'notice' }, h('p', {}, text))
      row.append(
        button('OK', () => {
          showing.delete(text)
          row.remove()
        }),
      )
      el.append(row)
    },
  }
}
