import * as THREE from 'three'
import { cageNumber } from '../sim/cages'
import type { GameState } from '../sim/types'
import type { AnimalView, FoxMove } from './animal'
import { BUSH, CAGE_SPACES, groundAt } from './garden'

export interface FoxView {
  root: THREE.Object3D
  /** Where its feet are. */
  position: THREE.Vector3
  /** It has reached the cage. */
  readonly arrived: boolean
  sync(visit: GameState['fox']['visit']): void
  /** A ball touched it. The last one drives it off. */
  hit(last: boolean): void
  /** It walks around those in `avoid`. While it is not `shown` its body rests, but it still gets where it is going. */
  update(dt: number, options?: { avoid?: { x: number; z: number }[]; shown?: boolean }): void
}
type Spot = [x: number, z: number]
/** From the bush to the front of a cage, coming from the side of the bush. */
function wayTo(x: number): Spot[] {
  const corner = x + Math.sign(BUSH.x - x || 1)
  return [[(BUSH.x + corner) / 2, 2.2], [corner, 1.25]]
}
/** Where it waits, from the middle of the cage, and what it does there before it moves on. */
const PACE: { at: Spot; move: FoxMove; seconds: number }[] = [
  { at: [-0.8, 1.2], move: 'paw', seconds: 2 },
  { at: [0.7, 1.15], move: 'sit', seconds: 2.5 },
  { at: [0.1, 1.05], move: 'paw', seconds: 2.4 },
  { at: [0.95, 1.4], move: 'idle', seconds: 1.2 },
]
const CREEP = 0.85
const FLEE = 3.6
const TURN_PER_SECOND = 9
/** It tumbles this long before it can run. */
const TUMBLE_SECONDS = 0.8

export function createFoxView(view: AnimalView<FoxMove>): FoxView {
  const { root } = view
  const { position } = root
  let doing: 'gone' | 'coming' | 'cage' | 'leaving' = 'gone'
  let way: Spot[] = []
  /** The middle of the cage it goes to. */
  let cageX = 0
  let step = 0
  let wait = 0
  let dazed = 0
  let avoid: { x: number; z: number }[] = []
  view.setVisible(false)

  const face = (x: number, z: number, dt: number) => {
    const wanted = Math.atan2(x, z)
    const turn = Math.atan2(Math.sin(wanted - root.rotation.y), Math.cos(wanted - root.rotation.y))
    root.rotation.y += turn * Math.min(1, TURN_PER_SECOND * dt)
  }
  /** Moves toward a spot. True once there. */
  const go = ([x, z]: Spot, speed: number, dt: number) => {
    const [dx, dz] = [x - position.x, z - position.z]
    const far = Math.hypot(dx, dz)
    // A place where someone stands is near enough from beside them.
    if (far < 0.03 || (far < 0.8 && avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 0.55))) return true
    view.play(speed > 2 ? 'run' : 'walk', { speed })
    let [vx, vz] = [dx / far, dz / far]
    for (const a of avoid) {
      const [ax, az] = [position.x - a.x, position.z - a.z]
      const close = Math.hypot(ax, az)
      if (close > 0.7 || close === 0) continue
      const [nx, nz] = [ax / close, az / close]
      if (vx * nx + vz * nz > 0) continue
      // Along their side instead of at them; when it is head-on, by way of the lawn.
      const along = vx * -nz + vz * nx
      const round = Math.abs(along) > 0.15 ? Math.sign(along) : Math.sign(nx) || 1
      vx = -nz * round + nx * Math.max(0, 0.6 - close) * 4
      vz = nx * round + nz * Math.max(0, 0.6 - close) * 4
    }
    const size = Math.hypot(vx, vz) || 1
    face(vx, vz, dt)
    const step = Math.min(far, speed * dt)
    position.x += (vx / size) * step
    // In front of the cage and everything beside it.
    position.z = Math.max(1, position.z + (vz / size) * step)
    position.y = groundAt(position.z)
    return step === far && Math.abs(size - 1) < 1e-6
  }
  return {
    root,
    position,
    get arrived() {
      return doing === 'cage'
    },
    sync(visit) {
      if (visit && (doing === 'gone' || doing === 'leaving')) {
        doing = 'coming'
        cageX = CAGE_SPACES[cageNumber(visit.cageId) - 1]?.x ?? 0
        way = wayTo(cageX)
        dazed = 0
        position.set(BUSH.x + 0.3, groundAt(BUSH.z), BUSH.z - 0.3)
        view.setVisible(true)
      } else if (!visit && (doing === 'coming' || doing === 'cage')) {
        doing = 'leaving'
        const [middle] = wayTo(cageX)
        way = [...(Math.abs(position.x - BUSH.x) > Math.abs(middle[0] - BUSH.x) ? [middle] : []), [BUSH.x, BUSH.z]]
      }
    },
    hit(last) {
      view.play(last ? 'somersault' : 'jump', { once: true })
      dazed = last ? TUMBLE_SECONDS : 0.5
    },
    update(dt, options = {}) {
      if (doing === 'gone') return
      avoid = options.avoid ?? []
      if (options.shown !== false) view.update(dt)
      if (dazed > 0) {
        dazed -= dt
        return
      }
      if (doing === 'cage') {
        const now = PACE[step % PACE.length]
        if (wait > 0) {
          wait -= dt
          // It looks at the birds.
          face((cageX - position.x) * 0.4, -position.z, dt)
          if (wait <= 0) step++
        } else if (go([cageX + now.at[0], now.at[1]], CREEP * 0.8, dt)) {
          wait = now.seconds
          view.play(now.move)
        }
        return
      }
      if (way.length && go(way[0], doing === 'coming' ? CREEP : FLEE, dt)) way.shift()
      if (way.length) return
      if (doing === 'coming') {
        doing = 'cage'
        step = 0
        wait = 0
      } else {
        doing = 'gone'
        view.setVisible(false)
      }
    },
  }
}
