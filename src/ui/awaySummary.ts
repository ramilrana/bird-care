import type { AwayReport } from '../sim/away'
import { stickerNews } from '../sim/album'
import { homeNames } from '../sim/cages'
import { button, count, h, list, screen } from './dom'

export interface AwaySummaryEvents {
  goFeed(): void
  close(): void
}
export function awayTime(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  const [days, hours, rest] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60]
  if (days) return count(days, 'day') + (hours ? ` ${count(hours, 'hour')}` : '')
  if (hours) return count(hours, 'hour') + (rest ? ` ${count(rest, 'minute')}` : '')
  return count(minutes, 'minute')
}
export function createAwaySummary(root: HTMLElement, on: AwaySummaryEvents) {
  const s = screen(root, 'away', 'While you were away', on.close)
  /** A few birds are named, many are counted, so the window fits a phone. */
  const some = (names: string[]) => (names.length > 3 ? count(names.length, 'bird') : list(names))
  const who = (names: string[], feeling: string) => (names.length ? `${some(names)} ${names.length > 1 ? 'are' : 'is'} ${feeling}` : '')
  const need = (empty: boolean, thing: string, cages: string[], names: string[], feeling: string) => {
    const where = cages.length ? ` in ${homeNames(cages)}` : ''
    const birds = names.length ? `${who(names, feeling)}.` : ''
    return empty || birds ? [h('p', { class: 'warning' }, [empty ? `The ${thing} is empty${where}.` : '', birds].filter(Boolean).join(' '))] : []
  }
  return {
    el: s.el,
    hide: s.hide,
    show(r: AwayReport) {
      const supplies = [...need(r.feederEmpty, 'feeder', r.feederCages ?? [], r.hungry, 'hungry'), ...need(r.bottleEmpty, 'water bottle', r.bottleCages ?? [], r.thirsty, 'thirsty')]
      const ill = r.sick.length ? [h('p', { class: 'warning' }, `${who(r.sick, 'sick')}.`)] : []
      const bowl = r.bowlEmpty ? [h('p', { class: 'warning' }, `The dog bowl is empty.${r.pupWaits ? ` ${r.pupWaits} grows again when there are bones.` : ''}`)] : []
      const warnings = [...ill, ...supplies, ...bowl]
      s.el.replaceChildren(
        h('h2', {}, warnings.length ? 'Your birds missed you' : 'Your birds are fine'),
        h('p', { class: 'note' }, `You were away for ${awayTime(r.realMs)}`),
        ...warnings,
        ...(r.hatched.length ? [h('p', { class: 'good' }, `${some(r.hatched)} hatched`)] : []),
        ...(r.grown.length ? [h('p', { class: 'good' }, who(r.grown, 'grown up'))] : []),
        ...(r.dogsGrown.length ? [h('p', { class: 'good' }, `Your dog ${list(r.dogsGrown)} is grown up`)] : []),
        ...(r.stickers.length ? [h('p', { class: 'good' }, stickerNews(r.stickers))] : []),
        ...(r.droppings ? [h('p', {}, `${count(r.droppings, 'dropping')} to collect`)] : []),
        supplies.length ? button('Go and feed them', on.goFeed, 'main') : button('Visit the birds', on.goFeed, 'main'),
        button('Close', on.close, 'quiet'),
      )
      s.show()
    },
  }
}
