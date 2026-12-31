// A test page for finding what is slow on a phone. It is not part of the finished game, and never touches the saved game.
import * as THREE from 'three'
import { newGame } from '../sim/newGame'
import { loadDogs, loadFox } from '../world/animal'
import { createDogFamily } from '../world/dogFamily'
import { createFoxView } from '../world/foxView'
import { createSlingshot } from '../world/slingshot'
import { createAviaryView } from '../world/aviary'
import { createCageView, loadCageModel } from '../world/cage'
import { createCageLife } from '../world/cageLife'
import { shiftLens, type Shot } from '../world/cameraRig'
import { loadFarCages } from '../world/farCages'
import { CAGE_SPACES } from '../world/garden'
import { ITEM_IDS, type Cage } from '../sim/types'
import { aviaryShot, cageShot, nestShot, upgradesShot } from '../world/shots'
import { loadPerson } from '../world/person'
import { detectQuality, QUALITY, type Quality } from '../world/quality'
import { createWorld } from '../world/world'

const say = document.querySelector<HTMLElement>('#say')!
const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r))
const at = (list: number[], k: number) => +([...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * k)] ?? 0).toFixed(1)

const touch = matchMedia('(pointer: coarse)').matches
const memoryGB = (navigator as { deviceMemory?: number }).deviceMemory
let stored: string | null = null
try {
  stored = localStorage.getItem('bird-care.quality')
} catch {}
const detected = detectQuality({ touch, memoryGB, shortSide: Math.min(screen.width, screen.height) })
const quality: Quality = stored && stored in QUALITY ? (stored as Quality) : detected

async function setUp() {
  document.querySelector('canvas')?.remove()
  const canvas = document.createElement('canvas')
  document.body.prepend(canvas)
  const world = createWorld(canvas, quality, true)
  const [garden] = world.scene.children.filter((o) => o instanceof THREE.Group)
  const source = await loadCageModel()
  const cage = createCageView(source, quality)
  cage.root.position.copy(CAGE_SPACES[0])
  world.scene.add(cage.root)
  const life = createCageLife(cage, quality)
  const far = await loadFarCages(cage.perchSeats, source)
  world.scene.add(far.root)
  // The fullest cage: a pair with four grown young.
  const { cages } = newGame('girl')
  for (let i = 0; i < 4; i++) cages[0].birds.push({ ...cages[0].birds[i % 2], id: `bird-${i + 3}`, place: 'young' })
  life.sync(cages[0])
  const looks = ['budgie-green', 'budgie-blue', 'cockatiel-grey', 'cockatiel-pearl', 'conure-green-cheeked', 'conure-sun']
  /** Six full cages of several colors, the first of which is the real one. */
  const six: Cage[] = CAGE_SPACES.map((_, c) => ({ ...cages[0], id: `cage-${c + 1}`, birds: cages[0].birds.map((b, i) => ({ ...b, id: `bird-${c}${i}`, look: c ? looks[(c + i) % 6] : b.look })) }))
  // A full aviary, in the second place, and a garden with three of them.
  const macaws = ['macaw-scarlet', 'macaw-blue-gold', 'macaw-green-winged']
  const big = (n: number): Cage => ({ ...cages[0], id: `aviary-${n}`, birds: cages[0].birds.map((b, i) => ({ ...b, id: `bird-9${n}${i}`, breed: 'macaw', look: macaws[i % 3] })) })
  const mixed = [cages[0], big(2), ...six.slice(2, 4), big(5), big(6)]
  const aviary = createAviaryView(source, quality)
  aviary.root.position.copy(CAGE_SPACES[1])
  aviary.root.visible = false
  world.scene.add(aviary.root)
  const aviaryLife = createCageLife(aviary, quality)
  aviaryLife.sync(mixed[1])
  const person = await loadPerson('girl', quality)
  person.root.position.set(0.9, 0, 3.1)
  person.root.rotation.y = Math.PI
  person.setSpeed(1.4)
  world.scene.add(person.root)
  const fox = await loadFox(quality)
  const foxView = createFoxView(fox)
  // The whole family, as many as there can be.
  const dogView = createDogFamily(await loadDogs(quality))
  const buddy = { id: 'dog-3', name: 'Buddy', sex: 'male' as const, born: false, ageDays: 24, food: 100, kept: false }
  dogView.sync([buddy, { ...buddy, id: 'dog-4', sex: 'female' }, { ...buddy, id: 'dog-5', born: true, ageDays: 12 }], 8)
  const sling = createSlingshot(world.scene)
  const animals = [fox.root, dogView.root]
  for (const a of animals) {
    a.visible = false
    world.scene.add(a)
  }
  /** A visit as in the game: the fox at the cage, the dog barking at it, and a ball in the air. */
  const player = { x: 0.9, z: 3.1, yaw: Math.PI, speed: 0 }
  const visit = (dt: number) => {
    if (animals[0].visible) {
      foxView.sync({ cageId: 'cage-1', left: 0.5, hits: 0, guarded: 0, out: 1 })
      foxView.update(dt, { avoid: [player] })
      sling.shoot(new THREE.Vector3(1.1, 1.12, 2.8), new THREE.Vector3(2.4, 0.3, 1))
      sling.update(dt, null)
    }
    if (animals[1].visible) dogView.update(dt, player, animals[0].visible ? foxView.position : null, false)
  }
  life.setDistance(5)
  // The same view as standing at the start of the game.
  world.camera.position.set(0.9, 1.74, 5.35)
  world.camera.lookAt(0.6, 1.2, 0)
  world.resize(innerWidth, innerHeight)
  const gl = canvas.getContext('webgl2') as WebGL2RenderingContext
  return { world, garden, cage, life, far, six, mixed, aviary, aviaryLife, full: cages[0], person, animals, visit, gl }
}
type Stage = Awaited<ReturnType<typeof setUp>>

const pixel = new Uint8Array(4)
async function measure(s: Stage, shadowStep?: number) {
  const draw = (dt: number) => s.world.render(shadowStep ?? dt)
  const finish = () => s.gl.readPixels(0, 0, 1, 1, s.gl.RGBA, s.gl.UNSIGNED_BYTE, pixel)
  for (let i = 0; i < 6; i++) {
    await nextFrame()
    draw(0.02)
  }
  finish()
  const gaps: number[] = []
  const moving: number[] = []
  const sending: number[] = []
  let last = await nextFrame()
  const end = last + 2200
  while (last < end) {
    const now = await nextFrame()
    const gap = now - last
    last = now
    gaps.push(gap)
    const a = performance.now()
    s.life.update(gap / 1000)
    if (s.aviary.root.visible) s.aviaryLife.update(gap / 1000)
    s.person.update(gap / 1000)
    s.visit(gap / 1000)
    s.far.update(gap / 1000)
    const b = performance.now()
    draw(gap / 1000)
    moving.push(b - a)
    sending.push(performance.now() - b)
  }
  const whole = (dt: number) => {
    const times: number[] = []
    for (let i = 0; i < 9; i++) {
      finish()
      const t = performance.now()
      s.world.render(dt)
      finish()
      times.push(performance.now() - t)
    }
    return at(times, 0.5)
  }
  return {
    fps: +((1000 * gaps.length) / gaps.reduce((x, y) => x + y, 0)).toFixed(1),
    gap: at(gaps, 0.5),
    gap95: at(gaps, 0.95),
    worst: at(gaps, 1),
    moving: at(moving, 0.5),
    sending: at(sending, 0.5),
    still: whole(0),
    withShadowRefresh: whole(1),
  }
}

async function run() {
  const results: Record<string, unknown> = {}
  let s = await setUp()
  const info = s.gl.getExtension('WEBGL_debug_renderer_info')
  const about = {
    when: new Date().toISOString(),
    browser: navigator.userAgent,
    gpu: info ? s.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
    cores: navigator.hardwareConcurrency,
    memoryGB: memoryGB ?? null,
    screen: [innerWidth, innerHeight, devicePixelRatio],
    drawn: [s.gl.drawingBufferWidth, s.gl.drawingBufferHeight],
    stored,
    detected,
    quality,
  }
  const hide = (list: THREE.Object3D[]) => {
    const shown = list.filter((o) => o.visible)
    for (const o of shown) o.visible = false
    return () => shown.forEach((o) => (o.visible = true))
  }
  const instanced = (cast: boolean) => s.garden.children.filter((o) => o instanceof THREE.InstancedMesh && o.count > 60 && !(o.geometry instanceof THREE.SphereGeometry) && !(o.geometry instanceof THREE.BoxGeometry) && o.castShadow === cast)
  const scale = (ratio: number) => () => {
    const old = QUALITY[quality].pixelRatio
    QUALITY[quality].pixelRatio = ratio
    s.world.resize(innerWidth, innerHeight)
    return () => {
      QUALITY[quality].pixelRatio = old
      s.world.resize(innerWidth, innerHeight)
    }
  }
  const sun = () => s.world.scene.children.find((o) => o instanceof THREE.DirectionalLight)!
  const plain = (kind: 'noise' | 'all') => () => {
    const changed: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
    const swaps = new Map<THREE.Material, THREE.Material>()
    s.world.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const m = o.material as THREE.MeshStandardMaterial
      if (!(m instanceof THREE.MeshStandardMaterial)) return
      if (kind === 'noise' && !m.customProgramCacheKey().startsWith('weathered')) return
      if (!swaps.has(m)) {
        const common = { color: m.color, map: m.map, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, depthWrite: m.depthWrite }
        swaps.set(m, kind === 'all' ? new THREE.MeshLambertMaterial(common) : new THREE.MeshStandardMaterial({ ...common, roughness: m.roughness, metalness: m.metalness, bumpMap: m.bumpMap, bumpScale: m.bumpScale }))
      }
      changed.push([o, m])
      o.material = swaps.get(m)!
    })
    return () => changed.forEach(([o, m]) => (o.material = m))
  }
  const look = (shot: Shot, front: boolean, all = false, near = true, calm = false) => () => {
    s.world.setCalmShadows(calm)
    if (all) s.life.sync({ ...s.full, items: [...ITEM_IDS], feeder: 8, bottle: 8 })
    s.cage.setItemsVisible(!near)
    const { camera } = s.world
    const old = camera.clone()
    camera.position.copy(shot.from)
    camera.lookAt(shot.target)
    camera.fov = shot.fov ?? 50
    s.world.resize(innerWidth, innerHeight)
    if (shot.shift) shiftLens(camera, shot.shift)
    s.cage.setFrontVisible(front)
    s.person.setVisible(false)
    s.life.setDistance(near ? 0.8 : camera.position.distanceTo(CAGE_SPACES[0]))
    return () => {
      s.world.setCalmShadows(false)
      s.life.sync(s.full)
      s.cage.setItemsVisible(true)
      camera.copy(old)
      s.world.resize(innerWidth, innerHeight)
      s.cage.setFrontVisible(true)
      s.person.setVisible(true)
      s.life.setDistance(5)
    }
  }
  const aspect = innerWidth / innerHeight
  const cases: [string, () => () => void, number?][] = [
    ['as it is', () => () => {}],
    ['cage window, 6 birds', look(cageShot(s.cage.perchSeats, aspect, 6), false, false, true, true)],
    ['cage window, 6 birds, shadows as often as before', look(cageShot(s.cage.perchSeats, aspect, 6), false)],
    ['nest window', look(nestShot(s.cage.nest, aspect), true)],
    ['cage window, 6 birds, every item', look(cageShot(s.cage.perchSeats, aspect, 6), false, true, true, true)],
    ['upgrades window', look(upgradesShot(aspect), false, true, false)],
    ['garden, every item', () => (s.life.sync({ ...s.full, items: [...ITEM_IDS], feeder: 8, bottle: 8 }), () => s.life.sync(s.full))],
    ['garden with the fox', () => ((s.animals[0].visible = true), () => void (s.animals[0].visible = false))],
    ['garden, fox, three dogs, every item', () => {
      s.animals.forEach((a) => (a.visible = true))
      s.life.sync({ ...s.full, items: [...ITEM_IDS], feeder: 8, bottle: 8 })
      return () => {
        s.animals.forEach((a) => (a.visible = false))
        s.life.sync(s.full)
      }
    }],
    ['six cages', () => (s.far.sync(s.six, 'cage-1'), () => s.far.sync([], 'cage-1'))],
    ['six cages, looking along the row', () => {
      s.far.sync(s.six, 'cage-1')
      const { camera } = s.world
      const old = camera.clone()
      camera.position.set(1.8, 1.74, 2.9)
      camera.lookAt(-8, 1.2, 0)
      return () => {
        s.far.sync([], 'cage-1')
        camera.copy(old)
      }
    }],
    ['six cages, fox, three dogs, every item', () => {
      s.far.sync(s.six, 'cage-1')
      s.animals.forEach((a) => (a.visible = true))
      s.life.sync({ ...s.full, items: [...ITEM_IDS], feeder: 8, bottle: 8 })
      return () => {
        s.far.sync([], 'cage-1')
        s.animals.forEach((a) => (a.visible = false))
        s.life.sync(s.full)
      }
    }],
    ['three cages and three aviaries', () => (s.far.sync(s.mixed, 'cage-1'), () => s.far.sync([], 'cage-1'))],
    ['standing at a full aviary', () => {
      s.far.sync(s.mixed, 'aviary-2')
      s.cage.root.visible = false
      s.aviary.root.visible = true
      s.aviary.setItems([...ITEM_IDS])
      s.aviaryLife.setDistance(5 / s.aviary.size)
      const old = s.world.camera.clone()
      s.world.camera.position.set(-2.8, 1.74, 5.35)
      s.world.camera.lookAt(-3.1, 1.2, 0)
      return () => {
        s.far.sync([], 'cage-1')
        s.cage.root.visible = true
        s.aviary.root.visible = false
        s.aviary.setItems([])
        s.world.camera.copy(old)
      }
    }],
    ['aviary upgrades window', () => {
      const undo = look(upgradesShot(aspect, CAGE_SPACES[1], true), false, false, false)()
      s.cage.root.visible = false
      s.aviary.root.visible = true
      s.aviary.setItems([...ITEM_IDS])
      s.aviary.setFrontVisible(false)
      return () => {
        undo()
        s.cage.root.visible = true
        s.aviary.root.visible = false
        s.aviary.setItems([])
        s.aviary.setFrontVisible(true)
      }
    }],
    ['aviary window, 6 macaws', () => {
      const undo = look(aviaryShot(s.aviary.perchSeats, aspect, 6), false, false, true, true)()
      s.cage.root.visible = false
      s.aviary.root.visible = true
      s.aviary.setFrontVisible(false)
      s.aviary.setItemsVisible(false)
      s.aviaryLife.setDistance(1)
      return () => {
        undo()
        s.cage.root.visible = true
        s.aviary.root.visible = false
        s.aviary.setFrontVisible(true)
        s.aviary.setItemsVisible(true)
      }
    }],
    ['garden with full feathers', () => (s.life.setDistance(0.8), () => s.life.setDistance(5))],
    ['no birds', () => (s.life.sync({ ...s.full, birds: [] }), () => s.life.sync(s.full))],
    ['no cage or birds', () => hide([s.cage.root])],
    ['no shadows', () => ((sun().castShadow = false), () => (sun().castShadow = true))],
    ['no leaves', () => hide(instanced(true))],
    ['simple light on everything', plain('all')],
    ['half size picture', scale(0.5)],
    ['as it is, again', () => () => {}],
  ]
  const total = cases.length + 1
  let n = 0
  const one = async (name: string, go: () => () => void, step?: number) => {
    say.textContent = `Testing ${++n} of ${total}. Please keep the screen on.`
    const undo = go()
    results[name] = await measure(s, step)
    undo()
  }
  for (const [name, go, step] of cases) await one(name, go, step)
  s.world.dispose()
  const smooth = !QUALITY[quality].smoothEdges
  QUALITY[quality].smoothEdges = smooth
  s = await setUp()
  await one(smooth ? 'with edge smoothing' : 'no edge smoothing', () => () => {})
  say.textContent = 'Sending the result'
  const sent = await fetch('/speed-report', { method: 'POST', body: JSON.stringify({ about, results }) }).then((r) => r.ok, () => false)
  const now = results['as it is'] as { fps: number }
  say.textContent = sent ? `Finished. Your phone draws ${now.fps} pictures a second. The result was sent to the laptop.` : `Finished, but the laptop did not get the result. Please take a screenshot: ${JSON.stringify(results)}`
}
run().catch((e) => {
  console.error(e)
  say.textContent = `The test stopped: ${e instanceof Error ? e.message : e}`
})
