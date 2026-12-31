/** Meters per second. */
export const WALK_SPEED = 1.4

/** How much of each animation to show, and how fast to step, at a given speed. */
export function walkBlend(speed: number) {
  const walk = Math.min(1, Math.max(0, speed / 0.5))
  return { idle: 1 - walk, walk, walkRate: speed > 0 ? Math.max(0.35, speed / WALK_SPEED) : 1 }
}
