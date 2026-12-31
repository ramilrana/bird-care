import * as THREE from 'three'
import { expect, test } from 'vitest'
// @ts-expect-error a plain tool without types
import { repaint } from './repaint.mjs'

/** A ball where every triangle has its own scrap of paint, colored by where it is. */
const scraps = () => {
  const g = new THREE.SphereGeometry(1, 48, 32).toNonIndexed()
  const position = g.attributes.position.array as Float32Array
  const count = position.length / 3
  const uv = new Float32Array(count * 2)
  const size = 256
  const cells = Math.ceil(Math.sqrt(count / 3))
  const pixels = new Uint8Array(size * size * 3)
  const paint = (x: number, y: number) => [Math.round(127 + 120 * x), Math.round(127 + 120 * y), 60]
  for (let t = 0; t < count / 3; t++) {
    const [cx, cy] = [(t % cells) / cells, Math.floor(t / cells) / cells]
    const middle = [0, 1].map((k) => (position[t * 9 + k] + position[t * 9 + 3 + k] + position[t * 9 + 6 + k]) / 3)
    for (let k = 0; k < 3; k++) uv.set([cx + [0.2, 0.8, 0.2][k] / cells, cy + [0.2, 0.2, 0.8][k] / cells], (t * 3 + k) * 2)
    for (let y = Math.floor(cy * size); y < (cy + 1 / cells) * size; y++) for (let x = Math.floor(cx * size); x < (cx + 1 / cells) * size; x++) if (x < size && y < size) pixels.set(paint(middle[0], middle[1]), (y * size + x) * 3)
  }
  return { position, normal: g.attributes.normal.array as Float32Array, uv, index: Uint32Array.from({ length: count }, (_, i) => i), pixels, size, paint }
}

test('a simpler shape keeps the colors of the one it came from, with no stray scraps', async () => {
  const from = scraps()
  const made = await repaint(from, { triangles: 600, size: 256 })
  expect(made.index.length / 3).toBeLessThanOrEqual(620)
  expect(made.index.length / 3).toBeGreaterThan(300)
  let wrong = 0
  for (let i = 0; i < made.index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => made.index[i + k])
    const mean = (list: ArrayLike<number>, width: number, k: number) => corners.reduce((n, v) => n + list[v * width + k], 0) / 3
    const [x, y] = [0, 1].map((k) => Math.floor(mean(made.uv, 2, k) * 256))
    const seen = made.pixels.subarray((y * 256 + x) * 3)
    const wanted = from.paint(mean(made.position, 3, 0), mean(made.position, 3, 1))
    if (Math.abs(seen[0] - wanted[0]) + Math.abs(seen[1] - wanted[1]) > 40) wrong++
  }
  expect(wrong).toBe(0)
  // Each corner knows which corner of the first shape it was, so bones can be carried over.
  made.source.forEach((s: number, i: number) => expect([0, 1, 2].map((k) => made.position[i * 3 + k])).toEqual([0, 1, 2].map((k) => from.position[s * 3 + k])))
  // Big patches share corners: far fewer than three for each triangle.
  expect(made.source.length).toBeLessThan(made.index.length * 0.6)
})
