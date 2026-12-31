import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { NestView } from './nest'
import { CAGE_SPACES } from './garden'
import { cageShot, nestShot, upgradesShot } from './shots'

const seats = [-0.055, 0.055, 0.165].map((z) => ({ position: new THREE.Vector3(-0.6, 1, z), yaw: 0 }))
const nest = { chickSpots: [0, 0.05].map((z) => ({ position: new THREE.Vector3(-0.6, 1.3, z), yaw: 0 })) } as unknown as NestView

test('every close-up of cage 4 is that of cage 1, moved along the wall', () => {
  const by = CAGE_SPACES[3].clone().sub(CAGE_SPACES[0])
  for (const aspect of [2.6, 0.6])
    for (const shot of [(at?: THREE.Vector3) => cageShot(seats, aspect, 3, at), (at?: THREE.Vector3) => nestShot(nest, aspect, at), (at?: THREE.Vector3) => upgradesShot(aspect, at)]) {
      const [one, four] = [shot(CAGE_SPACES[0]), shot(CAGE_SPACES[3])]
      expect(four.from.distanceTo(one.from.clone().add(by))).toBeLessThan(1e-9)
      expect(four.target.distanceTo(one.target.clone().add(by))).toBeLessThan(1e-9)
      expect([four.fov, four.shift]).toEqual([one.fov, one.shift])
    }
})
