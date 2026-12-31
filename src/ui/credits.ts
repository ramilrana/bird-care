import type { Credit } from '../credits/credits'
import { button, h, heading, screen } from './dom'

/** Who made what, and a word for parents: `notice` is another one, for a game with accounts. */
export function createCredits(root: HTMLElement, on: { back(): void; close(): void }, credits: Credit[], notice?: HTMLElement[]) {
  const s = screen(root, 'credits', 'Credits', on.close)
  const link = (text: string, url?: string) => (url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, text) : text)
  const one = (c: Credit) =>
    h('div', { class: 'credit' }, h('p', {}, `${c.what}: `, ...(c.title ? [link(`"${c.title}"`, c.url), ' by '] : []), c.by), h('p', { class: 'note' }, 'License: ', link(c.license, c.licenseUrl), c.changed ? `. ${c.changed}` : ''))
  s.el.append(
    heading('Credits', on.close),
    h('h3', {}, 'For parents'),
    ...(notice ?? [h('p', {}, 'This game has no advertisements, no purchases with real money and no accounts. It collects nothing about your child. The saved game, with the name that was typed, stays on this device.')]),
    ...[...new Set(credits.map((c) => c.group))].flatMap((g) => [h('h3', {}, g), ...credits.filter((c) => c.group === g).map(one)]),
    h('p', { class: 'note' }, 'The bird book names the page each fact was learned from.'),
    h('div', { class: 'choices' }, button('Back', on.back, 'quiet')),
  )
  return { ...s, show: () => (s.show(), void (s.el.scrollTop = 0)) }
}
