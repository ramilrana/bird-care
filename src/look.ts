// A page for judging how the birds, people and garden look. Not part of the game.
import * as THREE from 'three'
import { MOODS, type BirdMood } from './world/bird/animate'
import { BIRD_LOOKS } from './world/bird/looks'
import { createChick, type ChickStage } from './world/bird/chick'
import { createBird, type BirdView } from './world/bird/model'
import { loadDogs, loadFox } from './world/animal'
import { loadCage } from './world/cage'
import { CAGE_SPACES } from './world/garden'
import { loadPerson } from './world/person'
import { restingShade } from './world/nest'
import { WALK_SPEED } from './world/walk'
import { detectQuality, QUALITY, type Quality } from './world/quality'
import { createWorld } from './world/world'

const params = new URLSearchParams(location.search)
const quality =
  (params.get('q') as Quality | null) ??
  detectQuality({ touch: matchMedia('(pointer: coarse)').matches, memoryGB: (navigator as { deviceMemory?: number }).deviceMemory, shortSide: Math.min(screen.width, screen.height) })
const world = createWorld(document.querySelector('canvas')!, quality)
const cage = await loadCage(quality)
cage.root.position.copy(CAGE_SPACES[0])
world.scene.add(cage.root)
const pip = createBird(BIRD_LOOKS['lovebird-green'], quality, 1)
const mango = createBird(BIRD_LOOKS['lovebird-lutino'], quality, 2)
const birds = [pip, mango]
birds.forEach((b, i) => {
  b.moveTo(cage.perchSeats[i])
  cage.root.add(b.root)
})

// Eggs and young, in the nest box or on the perch.
let family: BirdView[] = []
const COLORS = ['lovebird-green', 'lovebird-lutino', 'lovebird-dutch-blue', 'lovebird-violet', 'lovebird-masked-blue']
let pair = 0
const shades: THREE.Object3D[] = []
const nestScene = (eggs: number[], stage: ChickStage | null) => {
  for (const o of [...family.map((b) => b.root), ...shades.splice(0)]) o.removeFromParent()
  family = stage ? cage.nest.chickSpots.map((spot, i) => {
    const b = createChick(BIRD_LOOKS[COLORS[(pair + i) % COLORS.length]], stage, quality, i + 4)
    b.moveTo(spot)
    cage.nest.contents.add(b.root)
    if (stage === 'hatchling') {
      const shade = restingShade(spot.position, 0.015, 0.026, spot.yaw)
      cage.nest.contents.add(shade)
      shades.push(shade)
    }
    return b
  }) : []
  cage.nest.setEggs(eggs)
  cage.nest.setOpen(true)
}
/** Which of the nest pictures is shown, from the owner's list. */
const NEST: Record<string, () => void> = {
  Eggs: () => nestScene([0.2, 0.2], null),
  Hatching: () => nestScene([0.95, 0.95], null),
  Hatchlings: () => nestScene([], 'hatchling'),
  Fledglings: () => nestScene([], 'fledgling'),
}
let onPerch: BirdView | null = null

const people = await Promise.all([loadPerson('girl', quality), loadPerson('boy', quality)])
people.forEach((p, i) => {
  p.root.position.set(i ? 0.45 : -0.45, 0.035, 1.05)
  world.scene.add(p.root)
})
const fox = await loadFox(quality)
const dog = (await loadDogs(quality))()
fox.root.position.set(-0.45, 0.035, 1.5)
dog.root.position.set(1.15, 0.035, 1.5)
world.scene.add(fox.root, dog.root)
let walking = false
const turn = (angle: number) => people.forEach((p) => (p.root.rotation.y = angle))

const target = new THREE.Vector3()
const from = new THREE.Vector3()
const view = (name: string) => {
  const c = CAGE_SPACES[0]
  cage.setFrontVisible(name === 'Garden')
  if (NEST[name]) NEST[name]()
  else cage.nest.setOpen(false)
  onPerch?.root.removeFromParent()
  onPerch = null
  mango.root.visible = name !== 'Young and grown'
  if (name === 'Animals' || name === 'Fox' || name === 'Dog') {
    const x = name === 'Fox' ? -0.45 : name === 'Dog' ? 1.15 : 0.35
    target.set(x, name === 'Animals' ? 0.6 : 0.33, 1.5)
    from.set(x + 0.5, name === 'Animals' ? 1.2 : 0.75, name === 'Animals' ? 5.2 : 3.6)
  } else if (name === 'People' || name === 'Faces') {
    const near = name === 'Faces'
    target.set(0, near ? 1.32 : 0.78, 1.05)
    from.set(near ? 0.1 : 0.4, near ? 1.36 : 1.15, near ? 2.6 : 4.2)
  } else if (NEST[name]) {
    // From above, inside the roof, looking down into the open box.
    const near = name === 'Fledglings' ? 0.42 : 0.24
    target.set(-0.6, name === 'Fledglings' ? 1.33 : 1.275, -0.332).add(c)
    from.copy(target).add(new THREE.Vector3(0.015, near, near * 0.28))
  } else if (name === 'Young and grown') {
    onPerch = createChick(BIRD_LOOKS['lovebird-green'], 'fledgling', quality, 9)
    onPerch.moveTo(cage.perchSeats[1])
    cage.root.add(onPerch.root)
    target.copy(cage.perchSeats[0].position).lerp(cage.perchSeats[1].position, 0.5).add(c).add(new THREE.Vector3(0, 0.055, 0))
    from.copy(target).add(new THREE.Vector3(0.5, 0.07, 0.1))
  } else if (name === 'Garden') {
    from.set(0.75, 2, 5.4)
    target.set(0.1, 1.15, 0)
  } else {
    target.copy(cage.perchSeats[0].position).lerp(cage.perchSeats[1].position, 0.5).add(c).add(new THREE.Vector3(0, 0.055, 0))
    from.copy(target).add(name === 'Birds' ? new THREE.Vector3(0.5, 0.07, 0.1) : name === 'Face' ? new THREE.Vector3(0.2, 0.05, 0.12) : new THREE.Vector3(0.12, 0.08, 0.42))
  }
  world.camera.fov = name === 'Garden' ? 50 : name === 'People' ? 36 : NEST[name] ? 30 : 32
  fit()
}
const fit = () => world.resize(innerWidth, innerHeight)
addEventListener('resize', fit)

const nav = document.querySelector('#nav')!
const button = (text: string, act: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = act
  nav.append(b)
}
for (const n of ['Eggs', 'Hatching', 'Hatchlings', 'Fledglings', 'Young and grown', 'Animals', 'Fox', 'Dog', 'People', 'Faces', 'Garden', 'Birds', 'Face', 'Side']) button(n, () => view(n))
const walk = () => {
  walking = !walking
  people.forEach((p) => p.setSpeed(walking ? WALK_SPEED : 0))
}
button('walk / stand', walk)
for (const [n, a] of [['front', 0], ['side', Math.PI / 2], ['back', Math.PI]] as const) button(`people: ${n}`, () => turn(a))
button('other chick colors', () => {
  pair += 2
  view(cage.nest.contents.visible && family[0] ? (family[0].height < 0.05 ? 'Hatchlings' : 'Fledglings') : 'Hatchlings')
})
for (const m of MOODS) button(m, () => birds.forEach((b) => b.setMood(m)))
button('fly', () => birds.forEach((b, i) => b.moveTo(b.root.position.x < 0 ? cage.perchSeats[6 + i] : cage.perchSeats[i])))
for (const m of ['idle', 'walk', 'run', 'sit', 'paw', 'jump', 'somersault'] as const) button(`fox: ${m}`, () => fox.play(m))
for (const m of ['idle', 'walk', 'trot', 'run', 'sit', 'lie', 'bark', 'eat'] as const) button(`dog: ${m}`, () => dog.play(m))
for (const [n, a] of [['front', 0], ['side', Math.PI / 2], ['back', Math.PI]] as const) button(`animals: ${n}`, () => (fox.root.rotation.y = dog.root.rotation.y = a))
for (const q of Object.keys(QUALITY)) button(`${q} detail`, () => (location.search = `?q=${q}`))
Object.assign(window, { world, people, fox, dog, walk, turn, birds, cage, view, mood: (m: BirdMood) => birds.forEach((b) => b.setMood(m)) })
view((params.get('view') as string | null) ?? 'Eggs')

const fps = document.querySelector('#fps')!
let last = performance.now()
let frames = 0
let since = last
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  birds.forEach((b) => b.update(dt))
  family.forEach((b) => b.update(dt))
  onPerch?.update(dt)
  cage.nest.update(dt)
  people.forEach((p) => p.update(dt))
  fox.update(dt)
  dog.update(dt)
  world.camera.position.copy(from)
  world.camera.lookAt(target)
  world.render(dt)
  frames++
  if (now - since > 1000) {
    fps.textContent = `${Math.round((frames * 1000) / (now - since))} fps, ${quality} detail`
    frames = 0
    since = now
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
