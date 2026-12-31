import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Gender } from '../sim/types'
import type { Quality } from './quality'
import { WALK_SPEED, walkBlend } from './walk'

export interface PersonView {
  root: THREE.Group
  setSpeed(metresPerSecond: number): void
  update(dt: number): void
  setVisible(v: boolean): void
}

export async function loadPerson(g: Gender, q: Quality): Promise<PersonView> {
  const gltf = await new GLTFLoader().loadAsync(`models/${g}.glb`)
  const root = new THREE.Group()
  root.add(gltf.scene)
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.castShadow = o.receiveShadow = true
    // The body moves outside its resting outline, so never skip drawing it by that outline.
    o.frustumCulled = false
    const m = o.material as THREE.MeshStandardMaterial
    if (m.map) m.map.anisotropy = q === 'low' ? 2 : 8
    m.envMapIntensity = 1
  })
  const stride = (gltf.scene.userData.strideSpeed as number | undefined) ?? WALK_SPEED
  const mixer = new THREE.AnimationMixer(gltf.scene)
  const action = (name: string) => {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name)
    if (!clip) throw new Error(`models/${g}.glb has no "${name}" animation`)
    const a = mixer.clipAction(clip)
    a.play()
    return a
  }
  const idle = action('idle')
  const walk = action('walk')
  let wanted = 0
  let speed = 0
  const apply = () => {
    const b = walkBlend(speed)
    idle.setEffectiveWeight(b.idle)
    walk.setEffectiveWeight(b.walk)
    walk.setEffectiveTimeScale((b.walkRate * WALK_SPEED) / stride)
  }
  apply()
  return {
    root,
    setSpeed(v) {
      wanted = v
    },
    update(dt) {
      speed += (wanted - speed) * Math.min(1, dt * 10)
      if (Math.abs(wanted - speed) < 0.01) speed = wanted
      apply()
      mixer.update(dt)
    },
    setVisible(v) {
      root.visible = v
    },
  }
}
