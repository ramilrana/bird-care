import type { Fact } from '../book/book'
import { breedOfLook, lookName } from '../sim/breeds'
import { homeName } from '../sim/cages'
import type { Bird, GameState } from '../sim/types'
import { capital } from '../sim/words'
import { button, h, heading, holdTaps, rebuild, screen, setText, siteOf } from './dom'

export interface GalleryEvents {
  book(): void
  close(): void
}
export const portraitOf = (look: string) => `birds/${lookName(look).startsWith('Unknown') ? 'lovebird-green' : look}.webp`

/** All birds of the player, each with a button that tells something about its species. */
export function createGallery(root: HTMLElement, on: GalleryEvents, facts: Fact[], random: () => number = Math.random) {
  const s = screen(root, 'gallery', 'My birds', on.close)
  const head = heading('My birds', on.close)
  const title = head.querySelector('h2')!
  const cards = h('div', { class: 'cards' })
  const none = h('p', {}, 'You have no birds now. The shop has eggs and mates.')
  const list = h('div', { class: 'album' }, none, cards, h('div', { class: 'choices' }, button('Read the bird book', on.book, 'quiet')))

  const picture = h('img', { alt: '', width: '320', height: '240' })
  const about = h('h3')
  const name = h('p', { class: 'ask' })
  const text = h('p', { class: 'telling' })
  const source = h('span', { class: 'note' })
  const trivia = h('div', { class: 'trivia' }, picture, h('div', { role: 'status' }, about, name, text, source), h('div', { class: 'choices' }, button('Another one', () => tell(at + 1), 'main'), button('Back to my birds', () => back(), 'quiet')))
  trivia.hidden = true
  s.el.append(head, list, trivia)

  let known = ''
  let shown: Bird | null = null
  let ours: Fact[] = []
  let at = 0
  function tell(n: number) {
    at = n % ours.length
    const fact = ours[at]
    setText(name, fact.title)
    setText(text, fact.text)
    s.el.scrollTop = 0
    setText(source, `Learned from ${siteOf(fact.source)}`)
  }
  function open(bird: Bird) {
    shown = bird
    ours = facts.filter((f) => f.topic === breedOfLook(bird.look) && (f.looks?.includes(bird.look) ?? true))
    if (!ours.length) return
    picture.src = portraitOf(bird.look)
    setText(about, `${bird.name}, ${lookName(bird.look)}`)
    // Not always the same one first.
    tell(Math.floor(random() * ours.length))
    list.hidden = true
    trivia.hidden = false
    holdTaps()
    trivia.querySelector('button')!.focus({ preventScroll: true })
  }
  function back() {
    list.hidden = false
    trivia.hidden = true
    holdTaps()
    const from = [...cards.querySelectorAll('button')].find((b) => b.dataset.bird === shown?.id)
    from?.focus({ preventScroll: true })
    from?.scrollIntoView?.({ block: 'nearest' })
  }
  const card = (bird: Bird, home: string) => {
    const more = button('', () => open(bird), 'bulb')
    more.dataset.bird = bird.id
    more.setAttribute('aria-label', `Trivia about ${bird.name}`)
    more.append(h('img', { src: 'icons/trivia.svg', alt: '', width: '28', height: '28' }))
    return h(
      'div',
      { class: 'card' },
      h('img', { src: portraitOf(bird.look), alt: '', width: '320', height: '240', loading: 'lazy' }),
      h('div', { class: 'who' }, h('div', {}, h('h3', {}, bird.name), h('p', {}, lookName(bird.look)), h('p', { class: 'note' }, `${bird.grown ? capital(bird.sex) : 'Chick'}, ${homeName(home)}`)), more),
    )
  }
  return {
    ...s,
    show() {
      list.hidden = false
      trivia.hidden = true
      s.show()
      s.el.scrollTop = 0
    },
    update(state: GameState) {
      setText(title, state.playerName ? `${state.playerName}'s birds` : 'My birds')
      const all = state.cages.flatMap((c) => c.birds.map((bird) => ({ bird, home: c.id })))
      const key = JSON.stringify(all.map(({ bird: b, home }) => [b.id, b.name, b.look, b.grown, home]))
      if (key === known) return
      known = key
      none.hidden = all.length > 0
      rebuild(s.el, () => cards.replaceChildren(...all.map((x) => card(x.bird, x.home))))
    },
  }
}
