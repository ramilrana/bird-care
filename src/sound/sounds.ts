import type { Breed } from '../sim/types'

export type SoundId = Breed | 'chicks' | 'fox' | 'dog' | 'coins' | 'food' | 'water' | 'clean' | 'chime' | 'wings'
/** `takes` is how many recordings there are to choose from. The files are all about equally loud, and `volume` sets them against each other. */
export const SOUNDS: Record<SoundId, { takes: number; volume: number }> = {
  lovebird: { takes: 4, volume: 0.45 },
  budgie: { takes: 4, volume: 0.4 },
  cockatiel: { takes: 3, volume: 0.45 },
  conure: { takes: 1, volume: 0.45 },
  africanGrey: { takes: 1, volume: 0.5 },
  macaw: { takes: 1, volume: 0.35 },
  chicks: { takes: 2, volume: 0.35 },
  fox: { takes: 1, volume: 0.8 },
  dog: { takes: 1, volume: 0.7 },
  coins: { takes: 1, volume: 0.5 },
  food: { takes: 1, volume: 0.9 },
  water: { takes: 1, volume: 0.8 },
  clean: { takes: 1, volume: 0.5 },
  chime: { takes: 1, volume: 0.6 },
  wings: { takes: 1, volume: 0.5 },
}
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[]
/** The file repeats itself a little at both ends, so jumping from the end of `loop` to its start is not heard. In seconds. */
export const GARDEN = { file: 'garden.mp3', volume: 0.2, loop: [0.5, 44.5] as const }

export const filesOf = (id: SoundId) => (SOUNDS[id].takes === 1 ? [`${id}.mp3`] : Array.from({ length: SOUNDS[id].takes }, (_, i) => `${id}-${i + 1}.mp3`))
