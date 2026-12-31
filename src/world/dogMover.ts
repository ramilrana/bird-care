import * as THREE from 'three'
import type { AnimalView, DogMove } from './animal'
import { groundAt, SOLIDS } from './garden'
import type { Walker } from './movement'

/** Between the shop and the selling table. */
export const DOG_PLACE = { bed: { x: 4.8, z: 0.3 }, bowl: { x: 4.45, z: 0.95 } }
/** Right of the selling table, in front of the potted plants. */
export const SECOND_BED = { x: 7.05, z: 0.95 }

/** Where one of the dogs lies and eats, and how near it keeps to the player. */
export interface DogPlace {
  bed: { x: number; z: number }
  /** Where it goes first, to walk straight into its bed. */
  door: { x: number; z: number }
  /** Beside the bowl. */
  eats: { x: number; z: number }
  /** Meters that it stays farther behind than the first dog. */
  gap: number
}
export interface DogNow {
  hungry: boolean
  /** Full enough to stop eating. */
  full: boolean
  /** There is something in the bowl. */
  bones: boolean
  /** Compared with a grown dog, which is 1. */
  size: number
  place: DogPlace
}
export interface DogMover {
  view: AnimalView<DogMove>
  position: THREE.Vector3
  readonly resting: boolean
  sync(now: DogNow): void
  /** Sits down and looks at the player for a moment. */
  greet(): void
  /** `fox` is where a fox is that it should chase. `home` calls it to its bowl. `others` are the dogs it makes room for. */
  update(dt: number, player: Walker, fox: THREE.Vector3 | null, home: boolean, others: readonly THREE.Vector3[], shown?: boolean): void
}
/** Near the pace of its own walk, trot and run, so that its steps are neither hurried nor dragged. */
const WALK = 0.9
const TROT = 1.9
const RUN = 4.2
/** How fast it speeds up and slows down, in meters per second, each second. */
const GAIN = 7
const TURN_PER_SECOND = 7
const REST_AFTER = 20
/** Everything it has to walk around lies behind this line, except its own bed. */
const FRONT = 0.95
const BODY = 0.3
/** From one dog to the next. */
const ELBOW = 0.75
const GREET_SECONDS = 1.6

/** Moves one dog. */
export function createDogMover(view: AnimalView<DogMove>): DogMover {
  const { position } = view.root
  let me: DogNow | null = null
  let near: readonly THREE.Vector3[] = []
  let greeting = 0
  /** How near it has come to its bed, and for how long it has come no nearer. */
  let bedBest = Infinity
  let bedWait = 0
  /** Its steps for this pace: small legs take more of them. */
  const step = (move: DogMove, speed: number) => view.play(move, { speed: speed / me!.size })
  let still = 0
  let resting = false
  let moving = false
  /** The player came too near, and it is making room. */
  let backing = false
  /** How fast it goes now, and whether it went anywhere in this picture. */
  let pace = 0
  let went = false
  /** Where it is going, how near it has come, and for how long it has come no nearer. */
  let aim = ''
  let best = Infinity
  let stuck = 0

  const face = (x: number, z: number, dt: number) => {
    const wanted = Math.atan2(x, z)
    const turn = Math.atan2(Math.sin(wanted - view.root.rotation.y), Math.cos(wanted - view.root.rotation.y))
    view.root.rotation.y += turn * Math.min(1, TURN_PER_SECOND * dt)
  }
  const blocked = (x: number, z: number) => SOLIDS.some((b) => x > b.minX - BODY && x < b.maxX + BODY && z > b.minZ - BODY && z < b.maxZ + BODY)
  /** How the other dogs push the way it takes. */
  const elbows = (bold: boolean) => {
    let [x, z] = [0, 0]
    const room = bold ? 0.5 : ELBOW
    for (const o of near) {
      const [ox, oz] = [position.x - o.x, position.z - o.z]
      const close = Math.hypot(ox, oz)
      if (close >= room || close < 1e-6) continue
      x += (ox / close) * (room - close) * 2.4
      z += (oz / close) * (room - close) * 2.4
    }
    return [x, z]
  }
  /** One step toward a place, around what is in the way. True once there. `goal` names the errand; on one, it will brush past the player rather than circle for ever. */
  const go = (x: number, z: number, wanted: number, player: Walker, dt: number, goal = '') => {
    const [dx, dz] = [x - position.x, z - position.z]
    const far = Math.hypot(dx, dz)
    if (goal !== aim) [aim, best, stuck] = [goal, Infinity, 0]
    const bold = !!goal && (goal === 'home' || stuck > 0.6)
    if (far < 0.06 || (goal === 'bowl' && bold && far < 0.55)) return true
    // Somebody stands where it eats, so it stays beside them.
    if ((goal === 'bowl' || goal === 'home') && ((stuck > 0.6 && far < 0.95) || (stuck > 2.5 && far < 2))) return true
    if (far < best - 0.04) {
      best = far
      // Once it has made up its mind it does not get shy again.
      if (stuck <= 0.6) stuck = 0
    } else stuck += dt
    const shy = bold ? 0 : 1.1
    let [vx, vz] = [dx / far, dz / far]
    // It bends its path around the player.
    const [px, pz] = [position.x - player.x, position.z - player.z]
    const close = Math.hypot(px, pz)
    if (close < shy && close > 0) {
      const push = (shy - close) * 2.4
      const round = Math.sign(px * vz - pz * vx) || 1
      vx += (px / close) * push + (pz / close) * -round * push * 0.5
      vz += (pz / close) * push + (px / close) * round * push * 0.5
      const l = Math.hypot(vx, vz) || 1
      vx /= l
      vz /= l
    }
    const [ex, ez] = elbows(bold)
    if (ex || ez) {
      const l = Math.hypot(vx + ex, vz + ez) || 1
      vx = (vx + ex) / l
      vz = (vz + ez) / l
    }
    went = true
    // It slows down before it is there.
    const aimed = goal && goal !== 'fox' ? Math.min(wanted, 0.6 + far * 2.5) : wanted
    pace = Math.max(0.3, pace + Math.max(-GAIN * dt, Math.min(GAIN * dt, aimed - pace)))
    const stride = Math.min(far, pace * dt)
    // Straight on, or else the smallest turn aside that is free.
    let free = false
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      const [ax, az] = [vx * c - vz * s, vx * s + vz * c]
      const [nx, nz] = [position.x + ax * stride, position.z + az * stride]
      const look = Math.min(far, 0.3)
      if (blocked(nx, nz) || (turn < 2 && blocked(position.x + ax * look, position.z + az * look))) continue
      position.set(nx, groundAt(nz), nz)
      face(ax, az, dt)
      free = true
      break
    }
    if (!free) {
      pace = 0
      view.play('idle')
      return false
    }
    // A little slower or faster than the border does not make it change its step again.
    const now = view.move
    const own = pace / Math.sqrt(me!.size)
    step(own > (now === 'run' ? 2.6 : 3) ? 'run' : own > (now === 'trot' ? 1.05 : 1.25) ? 'trot' : 'walk', pace)
    return false
  }
  return {
    view,
    position,
    get resting() {
      return resting
    },
    sync(next) {
      me = next
      view.root.scale.setScalar(next.size)
    },
    greet: () => void (greeting = GREET_SECONDS),
    update(dt, player, fox, home, others, shown = true) {
      if (!me) return
      near = others
      const { hungry, full, bones, place } = me
      greeting = Math.max(0, greeting - dt)
      if (!went) pace = 0
      went = false
      if (shown) view.update(dt)
      still = player.speed > 0 ? 0 : still + dt
      // The way may be free again.
      if (player.speed > 0) stuck = Math.min(stuck, 0.7)
      if (fox && !hungry) {
        resting = false
        const [dx, dz] = [position.x - fox.x, position.z - fox.z]
        const far = Math.hypot(dx, dz)
        // Once it barks, the fox may creep a little farther before it follows.
        if (far > (view.move === 'bark' ? 1.8 : 1.35)) {
          go(fox.x + (dx / far) * 1.1, Math.max(FRONT, fox.z + (dz / far) * 1.1), RUN, player, dt, 'fox')
          return
        }
        face(-dx, -dz, dt)
        view.play('bark')
        return
      }
      if (hungry || home || (view.move === 'eat' && !full && bones)) {
        resting = false
        // Beside the bowl, looking at it.
        if (!go(place.eats.x, place.eats.z, TROT, player, dt, home ? 'home' : 'bowl')) return
        face(DOG_PLACE.bowl.x - position.x, DOG_PLACE.bowl.z - position.z, dt)
        // A small pup cannot reach the dish yet, and sits by it.
        view.play(bones && !full && !greeting && me.size > 0.75 ? 'eat' : 'sit')
        return
      }
      const [dx, dz] = [player.x - position.x, player.z - position.z]
      const far = Math.hypot(dx, dz)
      if (greeting && !resting && position.z >= FRONT - 0.1) {
        face(dx, dz, dt)
        view.play('sit')
        return
      }
      if (still > REST_AFTER || (resting && player.speed === 0)) {
        const { bed, door } = place
        // Straight in from the front, clear of the shop and the table.
        const lined = Math.abs(position.x - bed.x) < 0.12
        if (!resting) {
          const left = Math.hypot(bed.x - position.x, bed.z - position.z)
          if (left < bedBest - 0.05) [bedBest, bedWait] = [left, 0]
          else bedWait += dt
          // Somebody stands in its way, so it lies down where it is.
          if (bedWait > 2.5 && position.z >= FRONT - 0.1) resting = true
        }
        if (!resting && !lined && position.z > FRONT - 0.1 && !go(door.x, door.z, WALK, player, dt, 'bed')) return
        if (!resting) {
          const [bx, bz] = [bed.x - position.x, bed.z - position.z]
          const left = Math.hypot(bx, bz)
          if (left > 0.05) {
            const part = Math.min(1, (WALK * dt) / left)
            position.x += bx * part
            position.z += bz * part
            position.y = groundAt(position.z) + 0.03
            face(bx, bz, dt)
            step('walk', WALK)
            pace = WALK
            went = true
            return
          }
        }
        resting = true
        view.play('lie')
        face(-0.8, 1, dt)
        return
      }
      resting = false
      ;[bedBest, bedWait] = [Infinity, 0]
      if (position.z < FRONT - 0.1) {
        // Out from between the shop and the table first.
        went = true
        pace = Math.min(TROT, Math.max(0.3, pace + GAIN * dt))
        position.z = Math.min(FRONT, position.z + pace * dt)
        position.y = groundAt(position.z)
        face(0, 1, dt)
        step(pace > 1.25 ? 'trot' : 'walk', pace)
        return
      }
      const { gap } = place
      if (far > 2.4 + gap) moving = true
      if (far < (player.speed ? 1.3 : 1.8) + gap) moving = false
      backing = far < (backing ? 1.25 : 0.75)
      // Beside the player it goes as fast as the player, and a little faster the farther it is behind.
      if (moving) {
        const there = go(player.x, Math.max(FRONT, player.z), Math.min(RUN, Math.max(0.6, player.speed + (far - 1.9 - gap) * 1.4)), player, dt)
        // As near as it can come to a player who is behind the cages.
        if (there) view.play('idle')
      } else if (backing) go(position.x - dx * 2, Math.max(FRONT, position.z - dz * 2), TROT, player, dt)
      else {
        face(dx, dz, dt)
        view.play(still > 5 ? 'sit' : 'idle')
      }
    },
  }
}
