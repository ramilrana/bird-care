import { h, setText } from './dom'

/** Fills in the loading screen that is already on the page, or makes one. */
export function createLoading(root: HTMLElement, fact: string) {
  let el = root.querySelector<HTMLElement>('#loading')
  if (!el) {
    el = h('div', { id: 'loading', class: 'loading' }, h('div', { class: 'title' }, h('h1', {}, 'Bird Care'), h('p', { class: 'fact' }), h('div', { class: 'bar' }, h('i'))))
    root.append(el)
  }
  const screen = el
  const bar = screen.querySelector<HTMLElement>('.bar')!
  for (const [k, v] of [['role', 'progressbar'], ['aria-label', 'Loading'], ['aria-valuemin', '0'], ['aria-valuemax', '100'], ['aria-valuenow', '0']]) bar.setAttribute(k, v)
  setText(screen.querySelector('.fact')!, fact)
  return {
    el: screen,
    step(done: number, total: number) {
      const part = Math.round((100 * done) / total)
      bar.setAttribute('aria-valuenow', String(part))
      bar.querySelector('i')!.style.width = `${part}%`
    },
    close: () => screen.remove(),
  }
}
