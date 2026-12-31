import * as THREE from 'three'
import { expect, test, vi } from 'vitest'
import { disposeTree, oneMeshPerMaterial, solidLeaf } from './materials'

test('removing a model frees its shapes and materials but keeps shared pictures', () => {
  const picture = new THREE.Texture()
  const material = new THREE.MeshStandardMaterial({ map: picture })
  const shape = new THREE.BoxGeometry()
  const root = new THREE.Group()
  root.add(new THREE.Group().add(new THREE.Mesh(shape, material)))
  const freed = { shape: vi.fn(), material: vi.fn(), picture: vi.fn() }
  shape.addEventListener('dispose', freed.shape)
  material.addEventListener('dispose', freed.material)
  picture.addEventListener('dispose', freed.picture)
  disposeTree(root)
  expect(freed.shape).toHaveBeenCalledTimes(1)
  expect(freed.material).toHaveBeenCalledTimes(1)
  expect(freed.picture).not.toHaveBeenCalled()
})

test('a solid leaf stays inside its picture and needs few triangles', () => {
  const g = solidLeaf()
  expect(g.index!.count / 3).toBeLessThanOrEqual(4)
  const { position, uv, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    expect(uv.getX(i)).toBeCloseTo(position.getX(i) + 0.5)
    expect(uv.getY(i)).toBeCloseTo(position.getY(i))
    expect(normal.getZ(i)).toBeGreaterThan(0)
  }
})

const partsOf = (root: THREE.Object3D) => {
  const list: THREE.Mesh[] = []
  root.traverse((o) => void (o instanceof THREE.Mesh && list.push(o)))
  return list
}
test('still parts that share a material are joined without moving', () => {
  const red = new THREE.MeshStandardMaterial()
  const blue = new THREE.MeshStandardMaterial()
  const root = new THREE.Group()
  root.position.set(5, 0, 0)
  const inner = new THREE.Group()
  inner.position.set(0, 3, 0)
  const a = new THREE.Mesh(new THREE.BoxGeometry(), red)
  a.position.x = -2
  inner.add(new THREE.Mesh(new THREE.BoxGeometry(), red))
  root.add(a, inner, new THREE.Mesh(new THREE.BoxGeometry(), blue))
  const before = new THREE.Box3().setFromObject(root)
  oneMeshPerMaterial(root)
  expect(partsOf(root).map((m) => m.material)).toHaveLength(2)
  expect(new Set(partsOf(root).map((m) => m.material))).toEqual(new Set([red, blue]))
  const after = new THREE.Box3().setFromObject(root)
  expect(after.min.distanceTo(before.min)).toBeLessThan(1e-6)
  expect(after.max.distanceTo(before.max)).toBeLessThan(1e-6)
})
test('parts that move, and parts with other shadows, are not joined', () => {
  const mat = new THREE.MeshStandardMaterial()
  const root = new THREE.Group()
  const make = (shadow = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(), mat)
    m.castShadow = shadow
    root.add(m)
    return m
  }
  const lid = make()
  make()
  make()
  make(true)
  oneMeshPerMaterial(root, [lid])
  expect(root.children).toContain(lid)
  expect(partsOf(root)).toHaveLength(3)
})
