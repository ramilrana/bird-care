import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, expect, test } from 'vitest'
import { createAviaryView } from './aviary'
import { createFarBird } from './bird/far'
import { BIRD_LOOKS } from './bird/looks'
import { createCageView, type CageView, type Seat } from './cage'

let source: THREE.Object3D
beforeAll(async () => {
  const f = readFileSync('public/models/cage.glb')
  source = (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer, '')).scene
})
/** The small blocks of space that a still bird fills with its outside. */
function blocks(look: string, seat: Seat, size: number) {
  const g = createFarBird(BIRD_LOOKS[look]).geometry
  const p = g.attributes.position
  const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i).applyAxisAngle(new THREE.Vector3(0, 1, 0), seat.yaw).add(seat.position)
  const filled = new Set<string>()
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
    const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / size))
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const q = a.clone().addScaledVector(b.clone().sub(a), u / n).addScaledVector(c.clone().sub(a), v / n)
      filled.add([q.x, q.y, q.z].map((k) => Math.floor(k / size)).join())
    }
  }
  return filled
}
function clashes(view: CageView, look: string, size: number) {
  const toys = Object.entries(view.toySpots) as [string, Seat][]
  const others: [string, Seat][] = [...view.perchSeats.map((s, i): [string, Seat] => [`perch ${i}`, s]), ...view.feederSpots.map((s, i): [string, Seat] => [`feeder ${i}`, s]), ...view.bottleSpots.map((s, i): [string, Seat] => [`bottle ${i}`, s])]
  const fill = new Map([...toys, ...others].map(([name, seat]) => [name, blocks(look, seat, size)]))
  const found: string[] = []
  toys.forEach(([a], i) => {
    for (const [b] of [...toys.slice(i + 1), ...others]) {
      const both = [...fill.get(a)!].filter((k) => fill.get(b)!.has(k)).length
      if (both > 2) found.push(`${a} and ${b}: ${both}`)
    }
  })
  return found
}
test.each(['cockatiel-grey', 'conure-sun', 'lovebird-green'])('a %s at a toy is in nobody\'s way in the cage', (look) => expect(clashes(createCageView(source, 'low'), look, 0.008)).toEqual([]))
test.each(['macaw-scarlet', 'african-grey'])('a %s at a toy is in nobody\'s way in the aviary', (look) => expect(clashes(createAviaryView(source, 'low'), look, 0.015)).toEqual([]))
