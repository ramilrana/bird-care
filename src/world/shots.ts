import * as THREE from 'three'
import type { Shot } from './cameraRig'
import type { CageView, Seat } from './cage'
import { AVIARY } from './aviary'
import type { NestView } from './nest'
import { DOG_PLACE } from './dogMover'
import { BENCH, CAGE_SPACES, SELLING_X, SHOP_X } from './garden'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** On a tall screen the window covers the lower half; on a wide one, the right side. */
const isTall = (aspect: number) => aspect < 1

/** Every bird on the perch, seen from inside the cage. They sit in the first `count` seats. */
export function cageShot(seats: Seat[], aspect: number, count = 2, at = CAGE_SPACES[0]): Shot {
  const used = seats.slice(0, Math.max(2, count)).map((s) => s.position)
  const [first, last] = [Math.min(...used.map((p) => p.z)), Math.max(...used.map((p) => p.z))]
  const mid = used[0].clone().lerp(used[1], 0.5).setZ((first + last) / 2).add(at)
  // A pair needs about 26 cm across, inside the part of the screen left free.
  const free = isTall(aspect) ? 1 : 0.52
  const width = last - first + 0.15
  // Back to the cage wall at most; a big family gets a wider lens instead.
  const distance = Math.min(0.8 - used[0].x, Math.max(0.62, width / (2 * Math.tan(Math.PI / 12) * aspect * free)))
  const half = Math.max(Math.tan(Math.PI / 12), width / (2 * distance * aspect * free))
  const fov = (Math.atan(half) * 360) / Math.PI
  const across = isTall(aspect) ? 0 : half * aspect * distance * 0.46
  const target = mid.clone().add(V(0, isTall(aspect) ? 0.05 - half * distance * 0.42 : 0.055, -across))
  return { from: target.clone().add(V(distance, 0.07, 0)), target, fov }
}
/** The big parrots on their long branch, from outside the open front. */
export function aviaryShot(seats: Seat[], aspect: number, count = 2, at = CAGE_SPACES[1]): Shot {
  const used = seats.slice(0, Math.max(2, Math.min(6, count))).map((s) => s.position)
  const [first, last] = [Math.min(...used.map((p) => p.x)), Math.max(...used.map((p) => p.x))]
  const tall = isTall(aspect)
  const fov = 30
  const half = Math.tan((fov * Math.PI) / 360)
  // The part of the screen the window leaves free, across and up. A macaw with its tail is almost a meter long.
  const [across, up] = tall ? [0.96, 0.42] : [0.5, 0.94]
  const distance = Math.max((last - first + 0.45) / (2 * half * aspect * across), 0.98 / (2 * half * up))
  const target = V((first + last) / 2, used[0].y + 0.02, used[0].z).add(at)
  return { from: target.clone().add(V(0, 0.12, distance)), target, fov, shift: tall ? [0, 0.55] : [-0.48, 0] }
}
/** Down into the open nest box, from just under the cage roof. */
export function nestShot(nest: NestView, aspect: number, at = CAGE_SPACES[0], { scale, offset }: CageView['nestPlace'] = { scale: 1, offset: V(0, 0, 0) }): Shot {
  const middle = nest.chickSpots[0].position.clone().lerp(nest.chickSpots[1].position, 0.5).multiplyScalar(scale).add(offset).add(at)
  return { from: middle.clone().add(V(0, 0.36, 0.055).multiplyScalar(scale)), target: middle, fov: 32, shift: isTall(aspect) ? [0, 0.5] : [-0.47, 0] }
}
/** The whole cage or aviary from the front, for seeing what has been bought. */
export function upgradesShot(aspect: number, at = CAGE_SPACES[0], big = false): Shot {
  const tall = isTall(aspect)
  const fov = 36
  const half = Math.tan((fov * Math.PI) / 360)
  // From a little to the side, so the post in the middle does not hide the extra nest box.
  // The part of the screen the window leaves free, and half the size of what has to fit in it.
  const [across, up] = tall ? [0.96, 0.42] : [0.5, 0.94]
  const distance = Math.max((big ? 1.36 : 1.12) / (half * aspect * across), (big ? 1.3 : 0.87) / (half * up))
  const target = V(0, big ? AVIARY.ridge / 2 + 0.03 : 1.03, 0.45).add(at)
  return { from: target.clone().add(V(0.24 * distance, 0.12, distance)), target, fov, shift: tall ? [0, 0.55] : [-0.48, 0] }
}
export function standShot(which: 'shop' | 'selling', aspect: number): Shot {
  const x = which === 'shop' ? SHOP_X : SELLING_X
  const tall = isTall(aspect)
  const distance = tall ? 4.6 : 3.4
  const side = tall ? 0 : 0.85
  const target = V(x + side, which === 'shop' ? (tall ? 0.6 : 1.2) : tall ? 0.2 : 0.8, 0.2)
  return { from: target.clone().add(V(0.25, 0.45, distance)), target }
}
/** The dog at its bowl, with its bed behind it. */
export function dogShot(aspect: number): Shot {
  const tall = isTall(aspect)
  const target = V((DOG_PLACE.bed.x + DOG_PLACE.bowl.x) / 2, 0.42, 0.75)
  return { from: target.clone().add(V(-0.9, 0.75, tall ? 4.4 : 2.9)), target, fov: 40, shift: tall ? [0, 0.5] : [-0.45, 0] }
}
/** The eggs behind the glass. */
export function incubatorShot(aspect: number): Shot {
  const tall = isTall(aspect)
  const target = V(BENCH.x - 0.05, BENCH.top + 0.22, BENCH.z)
  return { from: target.clone().add(V(-0.2, 0.22, tall ? 2.4 : 1.55)), target, fov: 36, shift: tall ? [0, 0.5] : [-0.45, 0] }
}
/** Both people side by side, for choosing one. */
export function chooseShot(aspect: number): Shot {
  const target = V(0, 0.52, 1.9)
  return { from: target.clone().add(V(0.25, 0.55, Math.max(2.9, 2.3 / aspect))), target, fov: 42 }
}
