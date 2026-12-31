import * as THREE from 'three'

/** Center x, y, z, then half-width across and half-depth. */
export type Ring = [number, number, number, number, number]
const ACROSS = new THREE.Vector3(1, 0, 0)

/** Describes a smooth tube through the rings: where a point on its skin is, which way is out, and which way is along. */
export function skin(rings: Ring[]) {
  const curve = new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[0], r[1], r[2])))
  const size = (t: number) => {
    const f = Math.min(t, 0.9999) * (rings.length - 1)
    const i = Math.floor(f)
    const s = THREE.MathUtils.smoothstep(f - i, 0, 1)
    return [THREE.MathUtils.lerp(rings[i][3], rings[i + 1][3], s), THREE.MathUtils.lerp(rings[i][4], rings[i + 1][4], s)]
  }
  return (t: number, angle: number) => {
    const center = curve.getPoint(t)
    const along = curve.getTangent(t)
    const side = ACROSS.clone().addScaledVector(along, -along.x).normalize()
    const back = along.clone().cross(side)
    const [rx, rz] = size(t)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return {
      center,
      along,
      point: center.clone().addScaledVector(side, c * rx).addScaledVector(back, s * rz),
      out: side.clone().multiplyScalar(c / rx).addScaledVector(back, s / rz).normalize(),
    }
  }
}

export function loft(rings: Ring[], material: THREE.Material, lengthSteps = 24, roundSteps = 20) {
  const at = skin(rings)
  const pos: number[] = []
  const index: number[] = []
  const w = roundSteps + 1
  for (let i = 0; i <= lengthSteps; i++) for (let j = 0; j <= roundSteps; j++) pos.push(...at(i / lengthSteps, (j / roundSteps) * Math.PI * 2).point.toArray())
  pos.push(...at(0, 0).center.toArray(), ...at(1, 0).center.toArray())
  const end = (lengthSteps + 1) * w
  for (let i = 0; i < lengthSteps; i++)
    for (let j = 0; j < roundSteps; j++) {
      const a = i * w + j
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  for (let j = 0; j < roundSteps; j++) index.push(end, j + 1, j, end + 1, lengthSteps * w + j, lengthSteps * w + j + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, material)
  material.side = THREE.DoubleSide
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
