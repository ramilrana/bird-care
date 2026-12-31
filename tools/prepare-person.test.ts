import { statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { describe, expect, test } from 'vitest'

describe.each(['girl', 'boy'])('%s', (who) => {
  const path = `public/models/${who}.glb`
  test('is small enough to load on a phone', () => {
    expect(statSync(path).size).toBeLessThan(6_000_000)
  })
  test('has a light model with pictures and both animations', async () => {
    const root = (await new NodeIO().read(path)).getRoot()
    const triangles = root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((t, p) => t + p.getIndices()!.getCount() / 3, 0)
    expect(triangles).toBeGreaterThan(5_000)
    expect(triangles).toBeLessThanOrEqual(25_000)
    expect(root.listTextures()).toHaveLength(4)
    expect(root.listAnimations().map((a) => a.getName()).sort()).toEqual(['idle', 'walk'])
  })
  test('walks on the spot, because the game moves the body', async () => {
    const root = (await new NodeIO().read(path)).getRoot()
    const walk = root.listAnimations().find((a) => a.getName() === 'walk')!
    const moves = walk.listChannels().filter((c) => c.getTargetPath() === 'translation')
    expect(moves.length).toBeGreaterThan(0)
    for (const c of moves) {
      const out = c.getSampler()!.getOutput()!
      const first = out.getElement(0, [])
      const last = out.getElement(out.getCount() - 1, [])
      expect(Math.hypot(...first.map((v, i) => v - last[i])), c.getTargetNode()!.getName()).toBeLessThan(3)
    }
    const stride = root.listScenes()[0].getExtras().strideSpeed as number
    expect(stride).toBeGreaterThan(0.8)
    expect(stride).toBeLessThan(1.4)
  })
})
