import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { createGarden } from './garden'
import { createPace } from './pace'
import { QUALITY, type Quality } from './quality'
import { createShadowClock } from './shadowClock'

export interface World {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** Shakes the fox's bush for some seconds. */
  rustle(seconds: number): void
  /** Gets the look of something ready, so its first picture does not stutter. */
  prepare(o: THREE.Object3D): void
  /** Redraws the shadows less often, to spare the phone. For the close-up of the birds. */
  setCalmShadows(on: boolean): void
  /** The fox's bush stands in front of the third cage, in the way of a view of it. */
  setBushVisible(v: boolean): void
  resize(w: number, h: number): void
  render(dt: number): void
  dispose(): void
}

/** One smoothed shadow sample in place of the five three.js takes. */
function useSingleShadowSample() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment
  const five = /float phi = interleavedGradientNoise\([^;]*;\s*shadow = \(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2;/
  if (!five.test(chunk)) return
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(five, 'shadow = texture( shadowMap, shadowCoord.xyz );')
}

/** `steady` keeps the picture size fixed, for measuring. */
export function createWorld(canvas: HTMLCanvasElement, q: Quality, steady = false): World {
  const settings = QUALITY[q]
  if (!settings.softShadows) useSingleShadowSample()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.smoothEdges })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const shadowsDue = createShadowClock()
  let calmShadows = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.5

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200)
  camera.position.set(0.75, 2, 6.1)
  camera.lookAt(0.1, 1.15, 0)

  const sunDir = new THREE.Vector3(0.55, 0.62, 0.75).normalize()
  const sky = new Sky()
  sky.scale.setScalar(150)
  const u = sky.material.uniforms
  u.rayleigh.value = 1.4
  u.mieCoefficient.value = 0.008
  u.sunPosition.value.copy(sunDir)
  const skyScene = new THREE.Scene()
  skyScene.add(sky)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(skyScene, 0.03, 0.1, 300)
  pmrem.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = 0.16
  scene.add(sky)

  const sun = new THREE.DirectionalLight('#ffe9c8', 4.2)
  sun.position.copy(sunDir).multiplyScalar(14)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(settings.shadowMap)
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 32 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.012
  const garden = createGarden(settings)
  scene.add(sun, sun.target, garden.root)
  let shaking = 0

  const pace = createPace()
  let sharpness = 1
  let size = [1, 1]
  const fit = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.pixelRatio) * sharpness)
    renderer.setSize(size[0], size[1], false)
  }

  return {
    scene,
    camera,
    resize(w, h) {
      size = [w, h]
      fit()
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    },
    prepare: (o) => void renderer.compile(o, camera, scene),
    setCalmShadows(on) {
      calmShadows = on
    },
    setBushVisible(v) {
      garden.bush.visible = v
    },
    rustle(seconds) {
      shaking = seconds
    },
    render(dt) {
      if (shaking > 0) {
        shaking = Math.max(0, shaking - dt)
        garden.bush.rotation.z = shaking && Math.sin(shaking * 23) * 0.05 * (0.4 + 0.6 * Math.abs(Math.sin(shaking * 1.7)))
      }
      const wanted = steady ? 1 : pace(dt)
      if (wanted !== sharpness) {
        sharpness = wanted
        fit()
      }
      // Shadows follow the view along the garden, in whole steps so they do not shimmer.
      const x = Math.round(camera.position.x)
      if (shadowsDue(dt, x, calmShadows)) renderer.shadowMap.needsUpdate = true
      sun.target.position.x = x
      sun.position.x = sunDir.x * 14 + x
      renderer.render(scene, camera)
    },
    dispose() {
      env.dispose()
      renderer.dispose()
    },
  }
}
