import { breedingBlock } from '../sim/breeding'
import { cageNumber, homeKind, homeName, homeNames } from '../sim/cages'
import { CONFIG } from '../sim/config'
import { isSick } from '../sim/health'
import type { Bird, Cage, GameState } from '../sim/types'
import { capital } from '../sim/words'
import { cleanliness } from '../sim/types'
import type { HomeKind } from '../sim/breeds'
import type { SpotId } from '../world/movement'
import { button, count, h, holdTaps, setText } from './dom'

export interface HudEvents {
  openCage(id: string): void
  openNest(cageId: string): void
  openDog(): void
  openSettings(): void
  openBook(): void
  openGallery(): void
  openToday(): void
  interact(): void
  toggleView(): void
}
export interface Alert {
  cageId: string
  text: string
  /** Opens the nest instead of the cage. */
  nest?: true
  /** Good news, not a need. */
  good?: true
  /** About the dog, not a cage. */
  dog?: true
  /** The key of the hint about the same thing. */
  hint?: string
}
const SPOT_LABELS: Record<Exclude<SpotId, `${HomeKind}-${number}`>, string> = { incubator: 'Incubator', shop: 'Shop', selling: 'Sell', dog: 'Dog' }

/** Names one bird, or counts several, so a big family does not fill the screen. */
const some = (hint: string, list: Bird[], one: string, many: string): [string, string][] => (list.length > 1 ? [[`${list.length} birds ${many}`, hint]] : list.map((b) => [`${b.name} ${one}`, hint]))
const supplies = (c: Cage, isShort: (left: number) => boolean, is: string) => [...(isShort(c.feeder) ? [[`food ${is}`, 'feed'] as [string, string]] : []), ...(isShort(c.bottle) ? [[`water ${is}`, 'water'] as [string, string]] : [])]
/** What a cage can need, most urgent first. */
const NEEDS: ((c: Cage) => [text: string, hint: string][])[] = [
  (c) => some('medicine', c.birds.filter(isSick), 'is sick', 'are sick'),
  (c) => some('weak', c.birds.filter((b) => b.health <= 50 && !isSick(b)), 'is unwell', 'are unwell'),
  (c) => some('feed', c.birds.filter((b) => b.hunger < 40), 'is hungry', 'are hungry'),
  (c) => some('water', c.birds.filter((b) => b.thirst < 40), 'is thirsty', 'are thirsty'),
  (c) => supplies(c, (left) => left <= 0, 'is empty'),
  (c) => supplies(c, (left) => left > 0 && left <= 1, 'is running low'),
  (c) => (cleanliness(c) <= 50 ? [['needs cleaning', 'clean']] : []),
  (c) => some('play', c.birds.filter((b) => b.happiness < 40), 'wants to play', 'want to play'),
]
const crowded = (c: Cage) => breedingBlock(c) === 'cageFull' && c.birds.some((b) => b.place === 'young' && b.grown)

/** A bird's name, with its cage once there are several. */
export function whereIs(s: GameState, birdId: string, name: string): string {
  const cage = s.cages.length > 1 && s.cages.find((c) => c.birds.some((b) => b.id === birdId))
  return cage ? `${name} (${homeName(cage.id)})` : name
}

/** One line for all new chicks, however many cages they are in. */
function chickNews(s: GameState, cages: string[]): Alert[] {
  if (!cages.length) return []
  const [first] = [...cages].sort((a, b) => cageNumber(a) - cageNumber(b))
  const text = s.cages.length < 2 ? 'New chicks! Look in the nest' : `New chicks in ${homeNames(cages)}!${cages.length > 1 ? '' : ' Look in the nest'}`
  return [{ cageId: first, text, nest: true, good: true, hint: `chicks:${first}` }]
}

/** What needs doing, most urgent first, whichever cage it is in. `newChicks` lists cages with chicks the player has not looked at yet. */
export function alertsFor(s: GameState, newChicks: string[] = []): Alert[] {
  const homes = s.cages.filter((c) => c.birds.length)
  const starved = s.dogs.filter((d) => d.food < CONFIG.dog.guardsAt)
  const about = (c: Cage, text: string): Alert => ({ cageId: c.id, text: `${capital(homeName(c.id))}: ${text}` })
  return [
    ...(starved.length ? [{ cageId: '', text: starved.length > 1 ? `${starved.length} dogs are hungry` : `Your dog ${starved[0].name} is hungry`, dog: true as const, hint: 'dog' }] : []),
    ...NEEDS.flatMap((need) => homes.flatMap((c) => need(c).map(([text, hint]) => ({ ...about(c, text), hint: `${hint}:${c.id}` })))),
    ...chickNews(s, newChicks),
    ...homes.filter(crowded).map((c): Alert => ({ ...about(c, 'no room for new eggs'), nest: true })),
  ]
}

export function createHud(root: HTMLElement, on: HudEvents) {
  const player = h('b', { class: 'player' })
  const coins = h('span')
  const day = h('span')
  const saved = h('span', { class: 'saved' }, 'Saved')
  /** Whether the online copy follows. Empty without an account. */
  const cloud = h('span', { class: 'cloud' })
  cloud.hidden = true
  const alerts = h('div', { class: 'alerts', 'aria-live': 'polite' })
  const today = button('Today', on.openToday, 'quiet')
  const act = button('', on.interact, 'main act')
  act.hidden = true
  const el = h('div', { class: 'hud' }, h('div', { class: 'status' }, h('div', { class: 'me' }, h('div', {}, player, saved), h('div', {}, coins, day, cloud)), today, button('My birds', on.openGallery, 'quiet'), button('Bird book', on.openBook, 'quiet'), button('Settings', on.openSettings, 'quiet')), alerts, h('div', { class: 'thumb' }, button('View', on.toggleView, 'round'), act))
  el.hidden = true
  root.append(el)
  let shown = ''
  let fade: ReturnType<typeof setTimeout> | undefined
  return {
    el,
    /** `shownHint` is the key of the hint on the card, which need not be said twice. `waiting` counts the gift and the finished goals to take. */
    update(s: GameState, newChicks: string[] = [], shownHint?: string, waiting = 0) {
      setText(today, waiting ? `Today (${waiting})` : 'Today')
      today.classList.toggle('waiting', waiting > 0)
      setText(player, s.playerName)
      setText(coins, count(s.coins, 'coin'))
      setText(day, `Day ${Math.floor(s.day) + 1}`)
      const next = alertsFor(s, newChicks)
        .filter((a) => !shownHint || a.hint !== shownHint)
        .slice(0, shownHint ? 2 : 3)
      const key = JSON.stringify(next)
      if (key === shown) return
      shown = key
      alerts.replaceChildren(...next.map((a) => button(a.text, () => (a.dog ? on.openDog() : (a.nest ? on.openNest : on.openCage)(a.cageId)), a.good ? 'alert good' : 'alert')))
    },
    setSpot(id: SpotId | null) {
      act.hidden = !id
      if (id) setText(act, id in SPOT_LABELS ? SPOT_LABELS[id as keyof typeof SPOT_LABELS] : `Open ${homeKind(id)}`)
    },
    /** `sent`, `waiting`, or `no` when it cannot go on by itself. Null without an account. */
    setCloud(how: 'sent' | 'waiting' | 'no' | null) {
      cloud.hidden = !how
      if (!how || cloud.dataset.how === how) return
      cloud.dataset.how = how
      cloud.setAttribute('role', 'img')
      cloud.setAttribute('aria-label', how === 'sent' ? 'Saved online' : how === 'waiting' ? 'Waiting to be saved online' : 'Not saved online')
    },
    /** Shows for a moment that the game is saved. */
    flashSaved() {
      saved.classList.add('on')
      clearTimeout(fade)
      fade = setTimeout(() => saved.classList.remove('on'), 1500)
    },
    show() {
      if (el.hidden) holdTaps()
      el.hidden = false
    },
    hide: () => void (el.hidden = true),
  }
}
