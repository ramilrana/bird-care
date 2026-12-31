// A gallery of every bird, for choosing colors and species. Not part of the game.
import * as THREE from 'three'
import type { BirdMood } from './world/bird/animate'
import { BIRD_LOOKS, SPECIES, type SpeciesId } from './world/bird/looks'
import { createBird, type BirdView } from './world/bird/model'
import { loft, type Ring } from './world/loft'
import { canvasTexture, makeRandom, standard, weathered } from './world/materials'
import { detectQuality, type Quality } from './world/quality'
import { createWorld } from './world/world'

const params = new URLSearchParams(location.search)
const quality =
  (params.get('q') as Quality | null) ??
  detectQuality({ touch: matchMedia('(pointer: coarse)').matches, memoryGB: (navigator as { deviceMemory?: number }).deviceMemory, shortSide: Math.min(screen.width, screen.height) })
const world = createWorld(document.querySelector('canvas')!, quality)

// A soft, out-of-focus garden, like a portrait photo.
const backdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(9, 5),
  new THREE.MeshBasicMaterial({
    toneMapped: false,
    map: canvasTexture(1024, 570, (g, w, h) => {
      const { next, range } = makeRandom(21)
      g.fillStyle = '#5d7446'
      g.fillRect(0, 0, w, h)
      g.filter = 'blur(26px)'
      for (let i = 0; i < 190; i++) {
        g.fillStyle = `hsla(${range(68, 118)},${range(22, 46)}%,${range(20, 62)}%,.55)`
        g.beginPath()
        g.arc(next() * w, next() * h, range(20, 90), 0, 7)
        g.fill()
      }
      g.filter = 'blur(7px)'
      for (let i = 0; i < 46; i++) {
        g.fillStyle = `hsla(${range(52, 92)},55%,84%,${range(0.08, 0.3)})`
        g.beginPath()
        g.arc(next() * w, next() * h * 0.8, range(8, 30), 0, 7)
        g.fill()
      }
    }),
  }),
)
world.scene.add(backdrop)

interface Row {
  group: THREE.Group
  birds: { view: BirdView; label: string; x: number }[]
  width: number
  tall: number
  below: number
}
const rows = new Map<string, Row>()
const bark = weathered(standard('#6e5846', 0.92), [70, 90, 90], 0.45)
const Y = 1.35
const Z = 1.1

function row(name: string): Row {
  const known = rows.get(name)
  if (known) return known
  const looks = Object.values(BIRD_LOOKS).filter((l) => (name === 'all' ? ['lovebird-green', 'budgie-blue', 'cockatiel-grey', 'conure-sun', 'african-grey', 'macaw-scarlet'].includes(l.id) : l.species === name || l.id === name))
  const order = Object.keys(SPECIES)
  looks.sort((a, b) => order.indexOf(a.species) - order.indexOf(b.species))
  const group = new THREE.Group()
  const birds: Row['birds'] = []
  let x = 0
  let last = 0
  let tall = 0
  let below = 0
  looks.forEach((l, i) => {
    const size = SPECIES[l.species].size
    x += i ? (last + size) * 0.05 : 0
    last = size
    const view = createBird(l, quality, i + 1)
    birds.push({ view, label: name === 'all' ? SPECIES[l.species].label : l.label, x })
    tall = Math.max(tall, view.height)
    below = Math.max(below, 0.045 * SPECIES[l.species].tail * size * 0.72)
  })
  const width = x + 0.07 * last + 0.07 * SPECIES[looks[0].species].size
  const thick = 0.0085 * Math.max(...looks.map((l) => SPECIES[l.species].size)) ** 0.8
  birds.forEach((b, i) => {
    b.x -= x / 2
    b.view.moveTo({ position: new THREE.Vector3(b.x, 0, 0), yaw: (i % 2 ? -1 : 1) * (looks.length > 1 ? 0.45 : 0.5) })
    group.add(b.view.root)
  })
  const branch: Ring[] = []
  for (let i = 0; i <= 8; i++) {
    const r = thick * (1 + 0.1 * Math.sin(i * 2.3))
    branch.push([-width * 0.75 + (width * 1.5 * i) / 8, r * 0.96, 0, r, r])
  }
  // The branch runs sideways, so it is built upright and laid down.
  const upright = branch.map(([a, b, c, r, s]) => [b, a, c, r, s] as Ring)
  const wood = loft(upright, bark, 60, 18)
  wood.rotation.z = -Math.PI / 2
  wood.scale.y = 1
  group.add(wood)
  wood.position.y = 0
  group.position.set(0, Y, Z)
  world.scene.add(group)
  const made = { group, birds, width, tall, below }
  rows.set(name, made)
  return made
}

let current = 'lovebird'
let side = 0
const target = new THREE.Vector3()
const from = new THREE.Vector3()
const tags = document.querySelector('#tags')!
function show(name: string) {
  current = name
  const r = row(name)
  for (const [k, v] of rows) v.group.visible = k === name
  tags.replaceChildren(
    ...r.birds.map((b) => {
      const t = document.createElement('div')
      t.className = 'tag'
      t.textContent = b.label
      return t
    }),
  )
  document.querySelectorAll<HTMLButtonElement>('[data-row]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.row === name)))
  frameRow()
}
function frameRow() {
  world.resize(innerWidth, innerHeight)
  const r = row(current)
  world.camera.fov = 26
  world.camera.updateProjectionMatrix()
  const high = r.tall * 1.12 + r.below * 0.75
  const half = Math.tan((13 * Math.PI) / 180)
  // Leave room for the buttons and name tags.
  const distance = Math.max((high * 0.72) / half, (r.width * 0.56) / (half * world.camera.aspect)) + 0.05
  target.set(0, Y + r.tall * 0.5 - r.below * 0.42, Z)
  from.set(Math.sin(side) * distance, 0.03 + r.tall * 0.12, Math.cos(side) * distance).add(target)
  backdrop.position.copy(target).addScaledVector(from.clone().sub(target).normalize(), -1.6)
  backdrop.lookAt(from)
}
addEventListener('resize', frameRow)

const nav = document.querySelector('#nav')!
const button = (text: string, act: () => void, id?: string) => {
  const b = document.createElement('button')
  b.textContent = text
  if (id) b.dataset.row = id
  b.onclick = act
  nav.append(b)
}
button('All sizes', () => show('all'), 'all')
for (const [id, s] of Object.entries(SPECIES)) button(id === 'africanGrey' ? s.label : `${s.label}s`, () => show(id), id)
button('Turn', () => {
  side = side === 0 ? 0.9 : side === 0.9 ? -0.9 : 0
  frameRow()
})
const mood = (m: BirdMood) => row(current).birds.forEach((b) => b.view.setMood(m))
for (const m of ['idle', 'treat', 'sleep'] as BirdMood[]) button(m, () => mood(m))
Object.assign(window, { world, rows, show, mood, turn: (a: number) => ((side = a), frameRow()) })

show((params.get('s') as SpeciesId | null) ?? 'lovebird')
document.querySelector('#busy')!.remove()
let last = performance.now()
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const r = row(current)
  r.birds.forEach((b, i) => {
    b.view.update(dt)
    const p = new THREE.Vector3(b.x, -r.below - 0.012, 0).add(r.group.position).project(world.camera)
    const t = tags.children[i] as HTMLElement
    t.style.left = `${((p.x + 1) * innerWidth) / 2}px`
    t.style.top = `${Math.min(innerHeight - 110, ((1 - p.y) * innerHeight) / 2)}px`
  })
  world.camera.position.copy(from)
  world.camera.lookAt(target)
  world.render(dt)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
