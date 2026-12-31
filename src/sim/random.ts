import type { GameState } from './types'

/** Repeatable chance, from 0 up to 1. It is kept in the save, so reloading cannot change what happens next. */
export function chance(s: GameState): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0
  let t = s.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const pick = <T>(s: GameState, list: readonly T[]): T => list[Math.floor(chance(s) * list.length)]
