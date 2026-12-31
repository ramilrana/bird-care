import type { SoundSetting } from '../sound/player'
import type { Install } from '../offline/install'
import type { Quality } from '../world/quality'
import { TOO_BIG } from '../save/file'
import { askSure, button, h, heading, screen, setText } from './dom'

export interface SettingsEvents {
  quality(q: Quality): void
  /** `settled` is false while the slider is still moving. */
  sound(setting: SoundSetting, settled: boolean): void
  /** Asked for by a tap, as browsers want. */
  fullScreen(): void
  credits(): void
  news(): void
  restart(): void
  saveFile(): void
  /** `text` is what the chosen file contains. */
  loadFile(text: string): void
  close(): void
}
const LEVELS: [Quality, string][] = [
  ['low', 'Low, fastest'],
  ['medium', 'Medium'],
  ['high', 'High, most detail'],
]
export function createSettings(root: HTMLElement, on: SettingsEvents, current: Quality, sound: SoundSetting = { volume: 0.7, muted: false }, canFill = false, install?: Install, hints?: { on: boolean; set(on: boolean): void }, account?: () => void) {
  const s = screen(root, 'settings', 'Settings', on.close)
  const levels = LEVELS.map(([q, label]) => {
    const b = button(label, () => on.quality(q), 'choice')
    b.setAttribute('aria-pressed', String(q === current))
    return b
  })
  // Volume zero is the same as off, and what was heard before comes back.
  let audible = sound.volume || 0.7
  let now: SoundSetting = { volume: audible, muted: sound.muted || !sound.volume }
  const volume = h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Volume' })
  volume.value = String(Math.round(now.volume * 100))
  const change = (next: SoundSetting, settled: boolean) => {
    now = next
    setText(toggle, now.muted ? 'Sound is off' : 'Sound is on')
    toggle.setAttribute('aria-pressed', String(!now.muted))
    on.sound(now, settled)
  }
  const toggle = button(now.muted ? 'Sound is off' : 'Sound is on', () => {
    volume.value = String(Math.round(audible * 100))
    change({ volume: audible, muted: !now.muted }, true)
  }, 'choice')
  toggle.setAttribute('aria-pressed', String(!now.muted))
  const slide = (settled: boolean) => () => {
    const at = Number(volume.value) / 100
    if (settled && at) audible = at
    change({ volume: at || audible, muted: !at }, settled)
  }
  volume.addEventListener('input', slide(false))
  volume.addEventListener('change', slide(true))
  const tips = button(hints?.on ? 'Hints are on' : 'Hints are off', () => {
    const next = tips.getAttribute('aria-pressed') !== 'true'
    setText(tips, next ? 'Hints are on' : 'Hints are off')
    tips.setAttribute('aria-pressed', String(next))
    hints!.set(next)
  }, 'choice')
  tips.setAttribute('aria-pressed', String(!!hints?.on))
  const byHand = h('p', { class: 'note' }, 'To put the game on your home screen, tap Share in Safari, then "Add to Home Screen". Your game does not move along by itself: first tap Save to a file here, then open the new icon, start a game, and use Load from a file there.')
  const toHome = button('Put on home screen', () => void install?.ask().then(offer), 'choice')
  function offer() {
    const how = install?.how() ?? 'none'
    toHome.hidden = how !== 'ask'
    byHand.hidden = how !== 'by hand'
  }
  offer()
  const sure = h('div', { class: 'sure' }, h('p', { class: 'warning' }, 'This deletes your game for good: all your birds, your coins and everything you bought.'))
  const ask = button('Start over', () => {
    ask.hidden = true
    askSure(sure)
  })
  const calm = () => {
    sure.hidden = true
    ask.hidden = false
  }
  sure.append(button('Yes, start over', on.restart, 'danger'), button('Keep playing', calm))
  calm()
  const pick = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Choose a save file' })
  pick.hidden = true
  const replace = h('div', { class: 'sure' }, h('p', { class: 'warning' }, 'This replaces your saved game with the one in the file.'))
  replace.hidden = true
  const done = () => {
    replace.hidden = true
    pick.value = ''
  }
  replace.append(
    h('div', { class: 'choices' }, button('Yes, load it', async () => {
      const file = pick.files?.[0]
      if (!file) return done()
      // Anything this big is no save file. Empty text is refused with a message.
      const text = file.size > TOO_BIG ? '' : await file.text().catch(() => '')
      done()
      on.loadFile(text)
    }, 'danger'), button('Keep my game', done)),
  )
  pick.addEventListener('change', () => pick.files?.length && askSure(replace))
  const files = h('div', { class: 'choices' }, button('Save to a file', on.saveFile), button('Load from a file', () => pick.click()))
  s.el.append(heading('Settings', on.close), h('h3', {}, 'Sound'), h('div', { class: 'choices sound' }, toggle, volume), ...(hints ? [h('h3', {}, 'Help'), h('div', { class: 'choices' }, tips)] : []), h('h3', {}, 'Picture'), h('div', { class: 'choices' }, ...(canFill ? [button('Full screen', on.fullScreen, 'choice')] : []), toHome), byHand, h('div', { class: 'choices' }, ...levels), h('p', { class: 'note' }, 'Changing this reloads the game. Your progress is kept.'), h('h3', {}, 'Saved game'), h('p', { class: 'note' }, 'The game saves by itself. A file lets you carry it to another device.'), ...(account ? [h('div', { class: 'choices' }, button('Keep my game online', account))] : []), files, pick, replace, h('div', { class: 'choices' }, button("What's new", on.news, 'quiet'), button('Credits, and for parents', on.credits, 'quiet')), ask, sure)
  return {
    ...s,
    show() {
      calm()
      done()
      offer()
      s.show()
    },
  }
}
