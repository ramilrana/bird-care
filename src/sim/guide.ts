import type { GameState } from './types'

/** The first day, in the order it is taught. The last card only says what comes next. */
export const GUIDE_STEPS = ['open', 'feed', 'water', 'play', 'clean', 'sell', 'end'] as const
export type GuideStep = (typeof GUIDE_STEPS)[number]

/** For a new game only. It leaves a little work for every step; the birds themselves are well. */
export function startGuide(s: GameState) {
  s.guide = [...GUIDE_STEPS]
  const [cage] = s.cages
  Object.assign(cage, { feeder: 2, bottle: 2, droppings: 2 })
  for (const b of cage.birds) b.happiness = 70
}
/** The player did this, whether or not it was asked for yet. */
export function guideDid(s: GameState, step: GuideStep) {
  if (!s.guide) return
  const left = s.guide.filter((x) => x !== step)
  s.guide = left.length ? left : null
}
export const skipGuide = (s: GameState) => void (s.guide = null)
