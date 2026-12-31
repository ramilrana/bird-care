import { button, h, screen } from './dom'

/** What changed since the player was last here. */
export function createNews(root: HTMLElement, on: { close(): void }, lines: string[]) {
  const s = screen(root, 'news', "What's new", on.close)
  s.el.append(h('h2', {}, "What's new"), h('ul', {}, ...lines.map((l) => h('li', {}, l))), button("Let's go", on.close, 'main'))
  return s
}
