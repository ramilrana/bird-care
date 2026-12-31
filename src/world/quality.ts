export type Quality = 'low' | 'medium' | 'high'

export interface QualitySettings {
  grass: number
  leaves: number
  /** Feathers per bird. */
  feathers: number
  shadowMap: number
  pixelRatio: number
  /** Leaves cut from solid shapes. Many phone chips are very slow at see-through cards. */
  solidLeaves: boolean
  smoothEdges: boolean
  /** Five shadow samples for every point instead of one. */
  softShadows: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { grass: 12_000, leaves: 6_000, feathers: 1_200, shadowMap: 1024, pixelRatio: 1, solidLeaves: true, smoothEdges: false, softShadows: false },
  medium: { grass: 30_000, leaves: 12_000, feathers: 2_500, shadowMap: 1536, pixelRatio: 1.5, solidLeaves: true, smoothEdges: true, softShadows: true },
  high: { grass: 85_000, leaves: 26_000, feathers: 5_800, shadowMap: 2048, pixelRatio: 1.5, solidLeaves: false, smoothEdges: true, softShadows: true },
}

export function detectQuality(d: { touch: boolean; memoryGB?: number; shortSide: number }): Quality {
  if (!d.touch && d.shortSide >= 600) return 'high'
  return (d.memoryGB ?? 0) >= 6 ? 'medium' : 'low'
}
