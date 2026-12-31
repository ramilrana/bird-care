import * as THREE from 'three'
import { BENCH } from './garden'
import { oneMeshPerMaterial, standard } from './materials'

/** Eggs rock when they are this close to hatching. */
const SOON = 0.9

/** A round tabletop incubator: a warm base with a clear dome over the eggs, on the bench beside the first cage. */
export function createIncubatorView() {
  const root = new THREE.Group()
  root.name = 'incubator'
  root.position.set(BENCH.x, BENCH.top, BENCH.z)
  /** Of the dome, and how high the base is. */
  const [r, base] = [0.19, 0.11]
  const shell = standard('#f0c24b', 0.45)
  const trim = standard('#f4efe2', 0.5)
  const steel = standard('#4b5a52', 0.45)
  const straw = standard('#c9a154', 0.95)
  const lamp = standard('#ffc061', 0.5, { emissive: new THREE.Color('#ff8a1c'), emissiveIntensity: 1.8 })
  const still = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    still.add(o)
  }
  const profile = (points: number[][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 36)
  add(profile([[0, 0], [r - 0.01, 0], [r + 0.03, 0.02], [r + 0.03, base - 0.02], [r + 0.012, base], [r - 0.012, base], [r - 0.012, base - 0.03], [0, base - 0.03]]), shell, 0, 0, 0)
  add(new THREE.TorusGeometry(r, 0.009, 8, 40).rotateX(Math.PI / 2), trim, 0, base + 0.002, 0)
  add(profile([[0, 0.022], [r * 0.6, 0.02], [r - 0.02, 0]]), straw, 0, base - 0.014, 0)
  // The warm lamp sits in the top of the dome, under a small knob.
  add(new THREE.CylinderGeometry(0.035, 0.05, 0.022, 20), trim, 0, base + r - 0.008, 0)
  add(new THREE.SphereGeometry(0.02, 14, 10), shell, 0, base + r + 0.014, 0)
  add(new THREE.SphereGeometry(0.026, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lamp, 0, base + r - 0.02, 0)
  // Its small screen and two buttons, on the front of the base.
  add(new THREE.BoxGeometry(0.09, 0.045, 0.02), steel, -0.02, base / 2, r + 0.024)
  add(new THREE.BoxGeometry(0.05, 0.016, 0.006), lamp, -0.02, base / 2, r + 0.035)
  for (const y of [-0.012, 0.012]) add(new THREE.SphereGeometry(0.008, 10, 8), trim, 0.045, base / 2 + y, r + 0.028)
  oneMeshPerMaterial(still)
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(r - 0.004, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#eefafb', roughness: 0.05, transparent: true, opacity: 0.34, depthWrite: false }),
  )
  glass.position.y = base

  const eggs = new THREE.Group()
  const pale = standard('#f3ead9', 0.6)
  // Rounder at one end, as eggs are.
  const shape = new THREE.LatheGeometry(
    Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * Math.PI
      return new THREE.Vector2(0.036 * Math.sin(a) * (1 - 0.13 * -Math.cos(a)), -0.048 * Math.cos(a))
    }),
    20,
  )
  for (const x of [-0.055, 0.055]) {
    const egg = new THREE.Mesh(shape, pale)
    egg.name = 'egg'
    egg.position.set(x, base + 0.04, 0.02)
    egg.rotation.x = 0.9
    egg.castShadow = egg.receiveShadow = true
    eggs.add(egg)
  }
  root.add(still, glass, eggs)
  root.visible = false
  let progress = 0
  let time = 0
  return {
    root,
    sync(incubator: { eggs: { progress: number } | null } | null) {
      root.visible = !!incubator
      eggs.visible = !!incubator?.eggs
      progress = incubator?.eggs?.progress ?? 0
    },
    update(dt: number) {
      if (!root.visible || !eggs.visible) return
      time += dt
      eggs.children.forEach((e, i) => {
        // A short shake now and then, each egg at its own time.
        const beat = Math.max(0, Math.sin(time * 1.3 + i * 2))
        e.rotation.z = progress > SOON ? 0.12 * beat * Math.sin(time * 14) : 0
      })
    },
  }
}
