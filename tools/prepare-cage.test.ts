import { NodeIO, type Document, type Node } from '@gltf-transform/core'
import { beforeAll, expect, test } from 'vitest'

let doc: Document
const triangles = (n: Node) =>
  (n.getMesh()?.listPrimitives() ?? []).reduce((t, p) => t + (p.getIndices() ?? p.getAttribute('POSITION')!).getCount() / 3, 0)
beforeAll(async () => {
  doc = await new NodeIO().read('public/models/cage.glb')
})

test('the cage is light enough for a phone', () => {
  const total = doc.getRoot().listNodes().reduce((t, n) => t + triangles(n), 0)
  expect(total).toBeGreaterThan(5_000)
  expect(total).toBeLessThanOrEqual(25_000)
})
test('hardware too small to see is gone', () => {
  expect(doc.getRoot().listNodes().map((n) => n.getName()).filter((n) => /bolt|screw|spacer|bracket|plug/.test(n))).toEqual([])
})
test('wire panels are flat and carry texture coordinates', () => {
  const wires = doc.getRoot().listNodes().filter((n) => /^(mesh_|door_mesh_|hatch_mesh_)/.test(n.getName()))
  expect(wires).toHaveLength(11)
  for (const n of wires) {
    expect(triangles(n), n.getName()).toBeLessThanOrEqual(24)
    expect(n.getMesh()!.listPrimitives()[0].getAttribute('TEXCOORD_0'), n.getName()).toBeTruthy()
  }
})
test('the front wire leaves the doors and hatches open', () => {
  const p = doc.getRoot().listNodes().find((n) => n.getName() === 'mesh_front')!.getMesh()!.listPrimitives()[0]
  const pos = p.getAttribute('POSITION')!
  const idx = p.getIndices()!
  let area = 0
  for (let i = 0; i < idx.getCount(); i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.getElement(idx.getScalar(i + k), []))
    area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2
  }
  // 1,742 x 1,289 mm panel, less two 605 x 933 doors and two 230 x 280 hatches
  expect(area / 1e6).toBeGreaterThan(0.85)
  expect(area / 1e6).toBeLessThan(1.05)
})
test('every part sold as an upgrade is still a separate part', () => {
  const names = doc.getRoot().listNodes().map((n) => n.getName())
  for (const part of ['swing', 'hoop', 'ladder', 'shelf', 'forage', 'bath_dish', 'cover_left', 'cover_right', 'nest_b', 'cup_b']) expect(names).toContain(part)
})
