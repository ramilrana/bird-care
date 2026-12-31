import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeEach, expect, test } from 'vitest'
import { createAnimal, type AnimalView, type FoxMove } from './animal'
import { unpack } from './packed'

let fox: AnimalView<FoxMove>
beforeEach(async () => {
  const b = readFileSync('public/models/fox.bcp')
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.readBinary(new Uint8Array(unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)))
  for (const t of doc.getRoot().listTextures()) t.dispose()
  const plain = await io.writeBinary(doc)
  fox = createAnimal<FoxMove>(await new GLTFLoader().parseAsync(plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer, ''), 'low')
})
/** Where the skin is now, for telling poses apart. */
const pose = () => {
  fox.root.updateMatrixWorld(true)
  const at: number[] = []
  fox.root.traverse((o) => void (o instanceof THREE.Bone && at.push(...o.getWorldPosition(new THREE.Vector3()).toArray())))
  return at
}
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) fox.update(0.05)
}
const apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

test('a movement played once goes back to the one before', () => {
  fox.play('sit')
  run(4)
  const sitting = pose()
  fox.play('somersault', { once: true })
  run(0.5)
  expect(fox.move).toBe('somersault')
  expect(apart(pose(), sitting)).toBeGreaterThan(0.1)
  run(3)
  expect(fox.move).toBe('sit')
  expect(apart(pose(), sitting)).toBeLessThan(0.05)
})
test('steps keep up with the ground', () => {
  const steps = (speed: number) => {
    fox.play('run', { speed })
    run(1)
    let far = 0
    let last = pose()
    for (let i = 0; i < 40; i++) {
      fox.update(0.01)
      const now = pose()
      far += apart(now, last)
      last = now
    }
    return far
  }
  const slow = steps(1.2)
  expect(steps(2.4) / slow).toBeGreaterThan(1.5)
})
test('changing movement glides instead of jumping', () => {
  fox.play('idle')
  run(1)
  let last = pose()
  fox.play('run', { speed: 1 })
  for (let i = 0; i < 20; i++) {
    fox.update(0.016)
    const now = pose()
    expect(apart(now, last)).toBeLessThan(0.06)
    last = now
  }
})
test('it is skipped when it is behind the camera, and never while any part could show', () => {
  fox.root.position.set(3, 0, -2)
  fox.root.updateMatrixWorld(true)
  const camera = new THREE.PerspectiveCamera(50, 2, 0.05, 50)
  const seen = (x: number, z: number) => {
    camera.position.set(3, 1, 2)
    camera.lookAt(x, 0.3, z)
    camera.updateMatrixWorld()
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let any = false
    fox.root.traverse((o) => void (o instanceof THREE.SkinnedMesh && (any ||= !o.frustumCulled || frustum.intersectsObject(o))))
    return any
  }
  expect(seen(3, 8)).toBe(false)
  expect(seen(3, -2)).toBe(true)
  // Only its nose or tail at the edge.
  expect(seen(6.2, -2)).toBe(true)
})
