import * as THREE from 'three'
import { expect, test } from 'vitest'
import { createCameraRig, MAX_PITCH } from './cameraRig'
import { SOLIDS as GARDEN_SOLIDS } from './garden'
import type { Box2, Walker } from './movement'

const w: Walker = { x: 0, z: 2, yaw: Math.PI, speed: 0 }
const still = { yaw: 0, pitch: 0 }
const settle = (rig: ReturnType<typeof createCameraRig>, solids: Box2[] = []) => {
  for (let i = 0; i < 120; i++) rig.update(w, still, solids, 1 / 60)
}

test('third person stands behind, first person looks from the eyes', () => {
  const cam = new THREE.PerspectiveCamera()
  const rig = createCameraRig(cam)
  settle(rig)
  expect(rig.view).toBe('third')
  expect(cam.position.z).toBeGreaterThan(3.5)
  rig.toggle()
  settle(rig)
  expect(rig.view).toBe('first')
  expect(Math.hypot(cam.position.x, cam.position.z - 2)).toBeLessThan(0.2)
  expect(cam.position.y).toBeGreaterThan(1.2)
})
test('you cannot look past straight up or down', () => {
  const cam = new THREE.PerspectiveCamera()
  const rig = createCameraRig(cam)
  rig.toggle()
  for (let i = 0; i < 50; i++) rig.update(w, { yaw: 0, pitch: 0.5 }, [], 1 / 60)
  const dir = cam.getWorldDirection(new THREE.Vector3())
  expect(Math.abs(Math.asin(dir.y))).toBeLessThanOrEqual(MAX_PITCH + 0.01)
})
test('the camera never sits inside a solid', () => {
  const cam = new THREE.PerspectiveCamera()
  const rig = createCameraRig(cam)
  const hut: Box2 = { minX: -2, maxX: 2, minZ: 3, maxZ: 6 }
  settle(rig, [hut])
  const p = cam.position
  expect(p.x > hut.minX && p.x < hut.maxX && p.z > hut.minZ && p.z < hut.maxZ).toBe(false)
})
test('the close-up glides to its place in half a second', () => {
  const cam = new THREE.PerspectiveCamera()
  const rig = createCameraRig(cam)
  settle(rig)
  const at = new THREE.Vector3(0.2, 1, 0.1)
  rig.focus({ from: at, target: new THREE.Vector3(-0.6, 1, 0) })
  rig.update(w, still, [], 0.2)
  expect(cam.position.distanceTo(at)).toBeGreaterThan(0.1)
  for (let i = 0; i < 25; i++) rig.update(w, still, [], 1 / 60)
  expect(cam.position.distanceTo(at)).toBeLessThan(0.01)
})
test('while aiming from behind, the middle of the view passes beside the player', () => {
  const camera = new THREE.PerspectiveCamera(50, 2, 0.05, 50)
  const rig = createCameraRig(camera)
  const w = { x: 0, z: 3, yaw: Math.PI, speed: 0 }
  const besidePlayer = () => {
    for (let i = 0; i < 60; i++) rig.update(w, { yaw: 0, pitch: 0 }, [], 0.05)
    const ahead = camera.getWorldDirection(new THREE.Vector3())
    const t = (w.z - camera.position.z) / ahead.z
    return Math.abs(camera.position.x + ahead.x * t - w.x)
  }
  expect(besidePlayer()).toBeLessThan(0.05)
  rig.aiming = true
  expect(besidePlayer()).toBeGreaterThan(0.35)
  rig.aiming = false
  expect(besidePlayer()).toBeLessThan(0.05)
})
test('aiming never puts the camera into the cage or the shop, wherever the player stands', () => {
  const camera = new THREE.PerspectiveCamera(50, 2, 0.05, 50)
  const rig = createCameraRig(camera)
  rig.aiming = true
  for (let x = -1.6; x <= 5; x += 0.4)
    for (const z of [0.8, 1, 1.4]) {
      if (GARDEN_SOLIDS.some((b) => x > b.minX - 0.22 && x < b.maxX + 0.22 && z > b.minZ - 0.22 && z < b.maxZ + 0.22)) continue
      for (let yaw = 0; yaw < 6.28; yaw += 0.52) {
        rig.yaw = yaw
        for (let i = 0; i < 25; i++) rig.update({ x, z, yaw: 0, speed: 0 }, still, GARDEN_SOLIDS, 0.1)
        const p = camera.position
        const inside = GARDEN_SOLIDS.some((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ)
        expect(inside, `${x.toFixed(1)}, ${z}, ${yaw.toFixed(2)}`).toBe(false)
      }
    }
})
