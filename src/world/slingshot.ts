import * as THREE from 'three'
import { CONFIG } from '../sim/config'
import { SOLIDS } from './garden'

export interface Slingshot {
  /** Sends a soft seed ball from the hand to a point. False when it is too soon after the last one. */
  shoot(from: THREE.Vector3, at: THREE.Vector3): boolean
  /** Moves the balls. Returns how many touched the fox, whose feet are at `target`. */
  update(dt: number, target: THREE.Vector3 | null): number
}
const SPEED = 16
const PULL = 5
const LIVES = 2.5
const MIDDLE = 0.25
const BALLS = 5
/** Balls fly over anything lower than they are; the cage and the shop are taller than this. */
const TALL = 1.1
const solid = (p: THREE.Vector3) => p.y < TALL && SOLIDS.some((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ)

export function createSlingshot(scene: THREE.Scene): Slingshot {
  const shape = new THREE.IcosahedronGeometry(0.045, 1)
  const look = new THREE.MeshStandardMaterial({ color: '#c9a154', roughness: 0.9 })
  const balls = Array.from({ length: BALLS }, () => {
    const mesh = new THREE.Mesh(shape, look)
    mesh.visible = false
    scene.add(mesh)
    return { mesh, speed: new THREE.Vector3(), age: 0 }
  })
  // Kept drawable, so its look can be made ready before the first shot.
  for (const b of balls) b.mesh.frustumCulled = false
  const line = new THREE.Line3()
  const near = new THREE.Vector3()
  const middle = new THREE.Vector3()
  let rest = 0
  return {
    shoot(from, at) {
      if (rest > 0) return false
      const ball = balls.find((b) => !b.mesh.visible)
      if (!ball) return false
      rest = CONFIG.slingshot.everySeconds
      ball.mesh.position.copy(from)
      ball.mesh.visible = true
      ball.age = 0
      // A low curve that passes exactly through the point aimed at.
      const seconds = Math.max(0.05, from.distanceTo(at) / SPEED)
      ball.speed.copy(at).sub(from).divideScalar(seconds)
      ball.speed.y += (PULL * seconds) / 2
      return true
    },
    update(dt, target) {
      rest = Math.max(0, rest - dt)
      let hits = 0
      for (const b of balls) {
        if (!b.mesh.visible) continue
        line.start.copy(b.mesh.position)
        b.mesh.position.addScaledVector(b.speed, dt)
        b.mesh.position.y -= (PULL * dt * dt) / 2
        b.speed.y -= PULL * dt
        b.age += dt
        line.end.copy(b.mesh.position)
        // The whole stretch counts, or a slow phone would let it jump through.
        const touched = target && line.closestPointToPoint(middle.copy(target).setY(target.y + MIDDLE), true, near).distanceTo(middle) < CONFIG.slingshot.reach
        if (touched) hits++
        if (touched || b.age > LIVES || b.mesh.position.y < -0.1 || solid(b.mesh.position)) b.mesh.visible = false
      }
      return hits
    },
  }
}
