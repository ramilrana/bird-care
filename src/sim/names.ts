import type { ActionResult } from './actions'
import { nameTaken } from './dog'
import { did } from './goals'
import type { GameState } from './types'

export const NAME_LENGTH = 12
/** Tidies a typed name. Empty when nothing readable is left. */
export function cleanName(text: string): string {
  // Joined emoji are held together by an invisible character, which is kept only there.
  const plain = text
    .replace(/(?<!\p{Extended_Pictographic}\uFE0F?)\u200D|\u200D(?!\p{Extended_Pictographic})/gu, '')
    .replace(/(?!\u200D)[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu, (c) => (/\s/.test(c) ? ' ' : ''))
    .replace(/[\u2800\u3164\u115F\u1160\uFFA0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const letters = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(plain)].map((s) => s.segment).filter((s) => s.length <= 24 && !/^[\p{M}\uFE0F]+$/u.test(s))
  return letters.slice(0, NAME_LENGTH).join('').replace(/ +/g, ' ').trim()
}

export function renameBird(s: GameState, birdId: string, text: string): ActionResult {
  const birds = s.cages.flatMap((c) => c.birds)
  const bird = birds.find((b) => b.id === birdId)
  if (!bird) return { ok: false, message: 'That bird is no longer here.' }
  const name = cleanName(text)
  if (!name) return { ok: false, message: 'Type a name first.' }
  const taken = nameTaken(s, name, birdId)
  if (taken) return { ok: false, message: taken }
  const before = bird.name
  bird.name = name
  if (before !== name) did(s, 'rename')
  return { ok: true, message: before === name ? `${name} keeps the same name.` : `${before} is now called ${name}.` }
}
