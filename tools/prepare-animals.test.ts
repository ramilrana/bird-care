import { readFileSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { KHRMeshQuantization, EXTTextureWebP } from '@gltf-transform/extensions'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, describe, expect, test } from 'vitest'
import { unpack } from '../src/world/packed'

const bytes = (which: string) => {
  const b = readFileSync(`public/models/${which}.bcp`)
  return new Uint8Array(unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
}
const io = () => new NodeIO().registerExtensions([KHRMeshQuantization, EXTTextureWebP])

describe.each([
  { which: 'fox', most: 3500, moves: ['idle', 'jump', 'paw', 'run', 'sit', 'somersault', 'walk'], tall: [0.5, 0.7], speeds: ['run', 'walk'] },
  { which: 'dog', most: 6000, moves: ['bark', 'eat', 'idle', 'lie', 'run', 'sit', 'trot', 'walk'], tall: [0.7, 0.82], speeds: ['run', 'trot', 'walk'] },
])('$which', ({ which, most, moves, tall, speeds }) => {
  let scene: THREE.Group
  let clips: THREE.AnimationClip[]
  let extras: Record<string, any>
  beforeAll(async () => {
    const doc = await io().readBinary(bytes(which))
    extras = doc.getRoot().listScenes()[0].getExtras()
    // Pictures need a browser to open.
    for (const t of doc.getRoot().listTextures()) t.dispose()
    const plain = await io().writeBinary(doc)
    const gltf = await new GLTFLoader().parseAsync(plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer, '')
    scene = gltf.scene
    clips = gltf.animations
  })
  /** The space the skin fills at a moment of a movement. */
  const space = (name: string, time: number) => {
    const mixer = new THREE.AnimationMixer(scene)
    mixer.clipAction(clips.find((c) => c.name === name)!).play()
    mixer.setTime(time)
    scene.updateMatrixWorld(true)
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    scene.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return
      o.skeleton.update()
      for (let i = 0; i < o.geometry.attributes.position.count; i += 3) box.expandByPoint(o.localToWorld(o.getVertexPosition(i, v)))
    })
    mixer.stopAllAction()
    return box
  }

  test('is small enough for a phone', async () => {
    expect(statSync(`public/models/${which}.bcp`).size).toBeLessThan(700_000)
    const root = (await io().readBinary(bytes(which))).getRoot()
    const triangles = root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices()!.getCount() / 3, 0)
    expect(triangles).toBeGreaterThan(1500)
    expect(triangles).toBeLessThanOrEqual(most)
    for (const t of root.listTextures()) expect(Math.max(...t.getSize()!)).toBeLessThanOrEqual(1024)
  })
  test('has every movement the game needs, and no others', () => expect(clips.map((c) => c.name).sort()).toEqual(moves))
  test('stands on the ground, at its size, facing forward', () => {
    const box = space('idle', 0.5)
    expect(Math.abs(box.min.y)).toBeLessThan(0.02)
    expect(box.max.y).toBeGreaterThan(tall[0])
    expect(box.max.y).toBeLessThan(tall[1])
    // Longer than wide, along z.
    expect(box.max.z - box.min.z).toBeGreaterThan((box.max.x - box.min.x) * 1.5)
  })
  test.runIf(which === 'dog')('its paws stay in place while it stands, sits, barks and eats, and go in pairs in a trot', () => {
    const paws = ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR']
    const at = (name: string, part: number) => {
      const clip = clips.find((c) => c.name === name)!
      const mixer = new THREE.AnimationMixer(scene)
      mixer.clipAction(clip).play()
      mixer.setTime(clip.duration * part)
      scene.updateMatrixWorld(true)
      const places = paws.map((p) => scene.getObjectByName(p)!.getWorldPosition(new THREE.Vector3()))
      mixer.stopAllAction()
      return places
    }
    for (const name of ['idle', 'sit', 'bark', 'eat']) {
      const start = at(name, 0)
      for (const part of [0.2, 0.35, 0.5, 0.8]) at(name, part).forEach((p, i) => expect(p.distanceTo(start[i]), `${name} ${paws[i]}`).toBeLessThan(0.012))
    }
    for (const part of [0.1, 0.35, 0.6, 0.85]) {
      const [fl, fr, rl, rr] = at('trot', part).map((p) => p.y > 0.035)
      expect([fl, fr], `trot at ${part}`).toEqual([rr, rl])
    }
  })
  test.runIf(which === 'dog').each(['walk', 'trot'])('in its %s the legs carry it: straight wrists, long steps, a quiet back', (name) => {
    const clip = clips.find((c) => c.name === name)!
    const mixer = new THREE.AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const where = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())
    const seen = Array.from({ length: 24 }, (_, k) => {
      mixer.setTime((clip.duration * k) / 24)
      scene.updateMatrixWorld(true)
      const [elbow, wrist, paw] = ['frontLwrL', 'frontHorselinkL', 'frontFootL'].map(where)
      return { back: where('chest').y, toe: where('frontToeL'), wrist: THREE.MathUtils.radToDeg(elbow.sub(wrist).angleTo(paw.sub(wrist))) }
    })
    mixer.stopAllAction()
    const range = (list: number[]) => Math.max(...list) - Math.min(...list)
    expect(range(seen.map((s) => s.back)), 'back').toBeLessThan(0.022)
    const standing = seen.filter((s) => s.toe.y < 0.018)
    expect(standing.length).toBeGreaterThan(7)
    expect(Math.min(...standing.map((s) => s.wrist)), 'wrist').toBeGreaterThan(150)
    expect(range(seen.map((s) => s.toe.z)), 'step').toBeGreaterThan(0.34)
    // No jerks: a joint never turns much faster from one moment to the next.
    const turns = seen.map((s, i) => s.wrist - seen[(i + 23) % 24].wrist)
    for (let i = 0; i < 24; i++) expect(Math.abs(turns[i] - turns[(i + 23) % 24]), `wrist at ${i}`).toBeLessThan(16)
  })
  test.runIf(which === 'dog')('no movement jumps when it begins again', () => {
    for (const clip of clips) {
      const mixer = new THREE.AnimationMixer(scene)
      mixer.clipAction(clip).play()
      const at = (t: number) => {
        mixer.setTime(t)
        scene.updateMatrixWorld(true)
        return ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR', 'head', 'tail_04'].map((n) => scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()))
      }
      const [first, last] = [at(0), at(clip.duration - 1e-4)]
      first.forEach((p, i) => expect(p.distanceTo(last[i]), clip.name).toBeLessThan(0.01))
      mixer.stopAllAction()
    }
  })
  test.runIf(which === 'dog')('nothing of it sinks into the ground when it rests, eats or barks', () => {
    for (const clip of clips.filter((c) => ['sit', 'lie', 'eat', 'bark', 'idle'].includes(c.name))) for (const part of [0, 0.25, 0.5, 0.75]) expect(space(clip.name, clip.duration * part).min.y, clip.name).toBeGreaterThan(-0.02)
  })
  test.runIf(which === 'dog').each(['walk', 'trot'])('in its %s the ground goes by as fast as the paws', (name) => {
    const clip = clips.find((c) => c.name === name)!
    const mixer = new THREE.AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const toe = (t: number) => {
      mixer.setTime(t)
      scene.updateMatrixWorld(true)
      return scene.getObjectByName('frontToeL')!.getWorldPosition(new THREE.Vector3())
    }
    const dt = clip.duration / 40
    const speeds = Array.from({ length: 40 }, (_, k) => [toe(k * dt), toe((k + 0.99) * dt)]).filter(([a, b]) => Math.max(a.y, b.y) < 0.0145).map(([a, b]) => (a.z - b.z) / (0.99 * dt)).sort((a, b) => a - b)
    mixer.stopAllAction()
    expect(speeds.length).toBeGreaterThan(5)
    expect(speeds[speeds.length >> 1] / extras.speeds[name]).toBeCloseTo(1, 1)
  })
  test('walks and runs on the spot, because the game moves the body', () => {
    for (const name of speeds) {
      const { duration } = clips.find((c) => c.name === name)!
      const [a, b] = [space(name, 0.001), space(name, duration * 0.999)].map((x) => x.getCenter(new THREE.Vector3()))
      expect(a.distanceTo(b), name).toBeLessThan(0.04)
      for (let k = 0; k < 6; k++) expect(space(name, (duration * k) / 6).min.y, name).toBeGreaterThan(-0.04)
      expect(extras.speeds[name]).toBeGreaterThan(0.2)
    }
    expect(extras.speeds.run).toBeGreaterThan(extras.speeds.walk)
  })
})
