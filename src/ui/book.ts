import type { Fact, TopicInfo } from '../book/book'
import { button, h, heading, rebuild, screen, siteOf } from './dom'

export interface BookEvents {
  quiz(): void
  close(): void
}

export function createBook(root: HTMLElement, on: BookEvents, topics: TopicInfo[], facts: Fact[]) {
  const s = screen(root, 'book', 'Bird book', on.close)
  const picture = h('img', { alt: '', width: '320', height: '240' })
  const page = h('div', { class: 'rows' })
  const tabs = topics.map((t) => button(t.name, () => open(t), 'choice'))
  const open = (t: TopicInfo) => {
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(topics[i] === t)))
    picture.src = t.picture
    rebuild(s.el, () =>
      page.replaceChildren(
        ...facts.filter((f) => f.topic === t.id).map((f) => h('div', { class: 'fact' }, h('h3', {}, f.title), h('p', {}, f.text), h('span', { class: 'note' }, `Learned from ${siteOf(f.source)}`))),
      ),
    )
    s.el.scrollTop = 0
  }
  s.el.append(
    heading('Bird book', on.close),
    h('div', { class: 'choices tabs' }, ...tabs),
    h('div', { class: 'page' }, h('div', { class: 'side' }, picture, button('Take the quiz', on.quiz, 'main'), h('p', { class: 'note' }, 'This is a game, so eggs hatch in minutes. Real birds need an adult to help, and a bird vet when they are ill.')), page),
  )
  open(topics[0])
  return s
}
