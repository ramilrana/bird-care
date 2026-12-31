import { WALK_SPEED } from './walk'

export interface Walker {
  x: number
  z: number
  /** The way the body faces; 0 is toward +z. */
  yaw: number
  speed: number
}
export interface Box2 {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}
export type SpotId = `cage-${number}` | `aviary-${number}` | 'incubator' | 'shop' | 'selling' | 'dog'
export interface Spot {
  id: SpotId
  x: number
  z: number
}

const BODY = 0.22
const TURN_PER_SECOND = 12

/** How deep a point is inside a solid, counting the width of the body. */
const depth = (x: number, z: number, b: Box2) =>
  Math.min(x - b.minX + BODY, b.maxX + BODY - x, z - b.minZ + BODY, b.maxZ + BODY - z)

/** `move` is right and forward from -1 to 1. With `lookYaw` 0 the camera looks toward -z. */
export function stepWalker(w: Walker, move: { x: number; y: number }, lookYaw: number, dt: number, solids: Box2[], bounds: Box2) {
  const push = Math.min(1, Math.hypot(move.x, move.y))
  if (push === 0) {
    w.speed = 0
    return
  }
  const k = 1 / Math.max(1, Math.hypot(move.x, move.y))
  const [right, ahead] = [move.x * k, move.y * k]
  const dx = right * Math.cos(lookYaw) - ahead * Math.sin(lookYaw)
  const dz = -right * Math.sin(lookYaw) - ahead * Math.cos(lookYaw)
  // Short steps, one direction at a time, so walls stop only the part that runs into them.
  const steps = Math.max(1, Math.ceil((WALK_SPEED * dt) / 0.05))
  const free = (x: number, z: number) => solids.every((b) => depth(x, z, b) <= 0 || depth(x, z, b) < depth(w.x, w.z, b))
  for (let i = 0; i < steps; i++) {
    const x = Math.min(bounds.maxX, Math.max(bounds.minX, w.x + (dx * WALK_SPEED * dt) / steps))
    if (free(x, w.z)) w.x = x
    const z = Math.min(bounds.maxZ, Math.max(bounds.minZ, w.z + (dz * WALK_SPEED * dt) / steps))
    if (free(w.x, z)) w.z = z
  }
  w.speed = WALK_SPEED * push
  const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw))
  w.yaw += turn * Math.min(1, TURN_PER_SECOND * dt)
}

export function nearestSpot(w: Walker, spots: Spot[], reach = 1.6): SpotId | null {
  let best: SpotId | null = null
  let least = reach
  for (const s of spots) {
    const d = Math.hypot(s.x - w.x, s.z - w.z)
    if (d <= least) [best, least] = [s.id, d]
  }
  return best
}
