import * as THREE from 'three'
import { createGame } from './game'
import { createSaveStore } from './save/save'
import { buy, collectDroppings, giveMedicine, petBird, play, refill, sellDroppings, takeHelp, treatCage, type ActionResult } from './sim/actions'
import type { HomeKind } from './sim/breeds'
import { buyCage, cageNumber, homeKind, homeName, moveBird } from './sim/cages'
import { buyEggs, buyIncubator } from './sim/incubator'
import { guideDid, skipGuide, startGuide, type GuideStep } from './sim/guide'
import { stickerNews } from './sim/album'
import { calendarDay, giftReady, takeGift } from './sim/gift'
import { goalsReady, swapGoal, takeGoal } from './sim/goals'
import { createHintPicker, hintsFor, keepBird, type Hint } from './sim/hints'
import { newGame } from './sim/newGame'
import { FACTS, QUESTIONS, TOPICS } from './book/book'
import { readSaveFile, writeSaveFile } from './save/file'
import { buyDog, dogGuards, fillBowl, isGrownDog, keepDog, renameDog, sellDog } from './sim/dog'
import { loveBlock, parentsOf } from './sim/pups'
import { foxArrived, hitFox, scareFoxOff } from './sim/fox'
import { buyItem, sellItem } from './sim/items'
import { sellHome } from './sim/refunds'
import { renameBird } from './sim/names'
import { answerQuestion, drawQuestion } from './sim/quiz'
import { createBook } from './ui/book'
import { createLoading } from './ui/loading'
import { createNamesPanel } from './ui/namesPanel'
import { createQuiz } from './ui/quiz'
import { createStart } from './ui/start'
import { joinReports } from './sim/away'
import { CONFIG } from './sim/config'
import { chickStage } from './world/bird/chick'
import { pairOf } from './sim/breeding'
import { moveIn, sellBird, sellEgg, takeMate } from './sim/trade'
import type { Gender, GameState, SimEvent } from './sim/types'
import { createCalls, soundsOf } from './sound/calls'
import { afterStart, NEWS, newsFor } from './news/news'
import { createDogTalk } from './talk/dogs'
import { createTalk } from './talk/talk'
import type { Occasion } from './talk/lines'
import { createBubble } from './ui/bubble'
import { createSound, readSetting } from './sound/player'
import type { SoundId } from './sound/sounds'
import { createAwaySummary } from './ui/awaySummary'
import { CREDITS } from './credits/credits'
import { createApi } from './account/api'
import { canProtect, makeCodeKey, makeKey } from './account/key'
import { createShelf } from './account/shelf'
import { createSync, type Sync } from './account/sync'
import { makeCode, makeUid } from './account/words'
import { createAccount, type AccountPage } from './ui/account'
import { accountNotice } from './ui/accountNotice'
import { saveCodePicture } from './ui/codePicture'
import { createCredits } from './ui/credits'
import { createInstall } from './offline/install'
import { keepOffline, useNewest } from './offline/offline'
import { createCagePanel } from './ui/cagePanel'
import { createChoose } from './ui/choose'
import { button, h, list } from './ui/dom'
import { createDogPanel } from './ui/dogPanel'
import { createGallery } from './ui/gallery'
import { createFoxAlert } from './ui/foxAlert'
import { createGameOver } from './ui/gameOver'
import { createGuide, homeToVisit } from './ui/guide'
import { alertsFor, createHud, whereIs } from './ui/hud'
import { createHintCard } from './ui/hintCard'
import { createIncubatorPanel } from './ui/incubatorPanel'
import { createMovePanel, type MoveFor } from './ui/movePanel'
import { createNestPanel } from './ui/nestPanel'
import { createNews } from './ui/news'
import { createNotices } from './ui/notices'
import { outline } from './ui/outline'
import { birdAt, createPetting, type Point } from './ui/petting'
import { createSelling } from './ui/selling'
import { loadProblem } from './ui/loadProblem'
import { createSettings } from './ui/settings'
import { createSideways, isPhone, needsTurning } from './ui/sideways'
import './ui/style.css'
import { createSupplies } from './ui/supplies'
import { createUpgrades } from './ui/upgrades'
import { createToast } from './ui/toast'
import { createToday } from './ui/today'
import { loadDogs, loadFox } from './world/animal'
import { createAviaryView } from './world/aviary'
import { createCageView, loadCageModel, type CageView } from './world/cage'
import { createCageLife, perched, type CageLife } from './world/cageLife'
import { createCameraRig, type Shot } from './world/cameraRig'
import { loadFarCages } from './world/farCages'
import { createFullCage, whichCage } from './world/fullCage'
import { BENCH, CAGE_SPACES, placeCages, SELLING_X, SHOP_X, SOLIDS, WALK_AREA } from './world/garden'
import { createIncubatorView } from './world/incubatorView'
import { createDogFamily, type DogFamily } from './world/dogFamily'
import { DOG_PLACE } from './world/dogMover'
import { createFoxView, type FoxView } from './world/foxView'
import { createInput, JOYSTICK } from './world/input'
import { nearestSpot, stepWalker, type Spot, type Walker } from './world/movement'
import { loadPerson, type PersonView } from './world/person'
import { detectQuality, QUALITY, type Quality } from './world/quality'
import { aviaryShot, cageShot, chooseShot, dogShot, incubatorShot, nestShot, standShot, upgradesShot } from './world/shots'
import { createSlingshot } from './world/slingshot'
import { createWorld } from './world/world'

const QUALITY_KEY = 'bird-care.quality'
const VIEW_KEY = 'bird-care.view'
const NAME_KEY = 'bird-care.name'
const SOUND_KEY = 'bird-care.sound'
const HINTS_KEY = 'bird-care.hints'
const NEWS_KEY = 'bird-care.news'
const WAITING: Panel[] = ['choose', 'start', 'names', 'move', 'book', 'quiz', 'gallery', 'credits', 'news', 'today', 'account']
const SPOTS: Spot[] = [
  { id: 'shop', x: SHOP_X, z: 1.1 },
  { id: 'selling', x: SELLING_X, z: 1.0 },
]
/** Only there when there is a dog. */
const DOG_SPOT: Spot = { id: 'dog', x: DOG_PLACE.bed.x - 0.15, z: 1.2 }
const INCUBATOR_SPOT: Spot = { id: 'incubator', x: BENCH.x, z: 0.9 }
/** From the middle of a home to its front, in meters. */
const HOME_FRONT = 0.45
type Panel = 'choose' | 'start' | 'names' | 'move' | 'incubator' | 'book' | 'quiz' | 'gallery' | 'credits' | 'cage' | 'nest' | 'upgrades' | 'dog' | 'shop' | 'selling' | 'away' | 'over' | 'settings' | 'news' | 'today' | 'account'

const canvas = document.querySelector<HTMLCanvasElement>('#view')!
const ui = document.querySelector<HTMLElement>('#ui')!
const starters = FACTS.filter((f) => f.topic === 'general')
const loading = createLoading(ui, starters[Math.floor(Math.random() * starters.length)].text)

/** A practice game for testing: rich, with the fox due in a minute, and kept apart from the real saved game. Only the development server has it. */
const practice = import.meta.env.DEV && new URLSearchParams(location.search).has('practice')
const storage = (() => {
  if (practice) {
    const kept = new Map<string, string>()
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as Storage
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
})()
const recall = (key: string) => {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}
const remember = (key: string, value: string) => {
  try {
    storage?.setItem(key, value)
    return !!storage
  } catch {
    return false
  }
}
const touch = matchMedia('(pointer: coarse)').matches
const picked = recall(QUALITY_KEY)
const quality: Quality =
  picked && picked in QUALITY
    ? (picked as Quality)
    : detectQuality({ touch, memoryGB: (navigator as { deviceMemory?: number }).deviceMemory, shortSide: Math.min(screen.width, screen.height) })

const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const install = createInstall(window, {
  agent: navigator.userAgent,
  touchPoints: navigator.maxTouchPoints,
  installed,
  apps: () => (navigator as { getInstalledRelatedApps?(): Promise<unknown[]> }).getInstalledRelatedApps?.() ?? Promise.resolve([]),
})
const worker = import.meta.env.PROD ? navigator.serviceWorker : undefined

async function run() {
  // Before anything is loaded is the only moment to change to a newer game.
  if (await useNewest(worker, () => location.reload())) return
  const STEPS = 5
  loading.step(1, STEPS)
  const world = createWorld(canvas, quality)
  loading.step(2, STEPS)
  const source = await loadCageModel()
  loading.step(3, STEPS)
  /** The full cage, and the full aviary once there is one. */
  const homes: Partial<Record<HomeKind, { view: CageView; root: THREE.Object3D; life: CageLife }>> = {}
  const homeOf = (kind: HomeKind) => {
    const made = homes[kind]
    if (made) return made
    const view = kind === 'aviary' ? createAviaryView(source, quality) : createCageView(source, quality)
    world.scene.add(view.root)
    // Its look is made ready now, so that its first picture does not stutter.
    world.prepare(view.root)
    view.root.visible = false
    return (homes[kind] = { view, root: view.root, life: createCageLife(view, quality) })
  }
  const far = await loadFarCages(homeOf('cage').view.perchSeats, source)
  world.scene.add(far.root)
  const full = createFullCage(homeOf, far)
  const incubatorView = createIncubatorView()
  world.scene.add(incubatorView.root)
  const rig = createCameraRig(world.camera)
  const input = createInput(canvas)
  const walker: Walker = { x: 0.9, z: 3.1, yaw: Math.PI, speed: 0 }

  const people = new Map<Gender, PersonView>()
  const person = async (g: Gender) => {
    if (!people.has(g)) {
      const p = await loadPerson(g, quality)
      people.set(g, p)
      world.scene.add(p.root)
    }
    return people.get(g)!
  }

  // --- Windows. One is open at a time, and walking stops while it is.
  let panel: Panel | null = null
  const aspect = () => innerWidth / innerHeight
  /** The cage that the windows are about. */
  let shown = 'cage-1'
  const shownCage = () => game.state?.cages.find((c) => c.id === shown)
  const placeOf = (id: string) => CAGE_SPACES[cageNumber(id) - 1]
  /** These windows look into a cage. */
  const ofCage = (p: Panel | null) => p === 'cage' || p === 'names' || p === 'nest' || p === 'upgrades' || p === 'move'
  const grownBirds = () => {
    const c = shownCage()
    return c ? perched(c) : 2
  }
  let framed = 0
  /** Seconds since the view moved into a cage. */
  let insideFor = 0
  /** The close-up of the birds. With nobody on the perch, the whole cage is shown instead. */
  const closeUp = (p: Panel | null) => (p === 'cage' || p === 'names' || p === 'move') && grownBirds() > 0
  /** These views are so close that nothing else needs to be drawn. */
  const inside = (p: Panel | null) => closeUp(p) || p === 'nest'
  function homeShot(p: Panel | null): Shot {
    const big = homeKind(shown) === 'aviary'
    const { view } = homeOf(homeKind(shown))
    if (closeUp(p)) return (big ? aviaryShot : cageShot)(view.perchSeats, aspect(), grownBirds(), placeOf(shown))
    if (p === 'nest') return nestShot(view.nest, aspect(), placeOf(shown), view.nestPlace)
    return upgradesShot(aspect(), placeOf(shown), big)
  }
  const shotFor = (p: Panel | null): Shot | null =>
    ofCage(p) ? homeShot(p) : p === 'incubator' ? incubatorShot(aspect()) : p === 'dog' ? dogShot(aspect()) : p === 'shop' || p === 'selling' ? standShot(p, aspect()) : p === 'choose' ? chooseShot(aspect()) : null
  const toast = createToast(ui)
  const tell = (r: ActionResult) => {
    toast.show(r.message, !r.ok)
    if (game.state) refresh(game.state)
  }

  const notices = createNotices(ui)
  let paused = false
  let idling = false
  let upright = false
  const heard = readSetting(recall(SOUND_KEY))
  const sound = createSound({
    makeContext: () => ('AudioContext' in window ? new AudioContext() : null),
    async fetchFile(file) {
      const r = await fetch(`${import.meta.env.BASE_URL}sounds/${file}`)
      if (!r.ok) throw new Error(`${r.status}`)
      return r.arrayBuffer()
    },
    setting: heard,
    random: Math.random,
    wait: () => new Promise((r) => setTimeout(r, 15_000)),
  })
  const calls = createCalls(Math.random)
  const hush = () => sound.setQuiet(document.hidden || upright || paused || idling)
  // The browser counts a finished tap or a key as leave to play sound, not the start of a touch.
  for (const type of ['click', 'pointerup', 'touchend', 'keydown']) addEventListener(type, () => sound.tapped(), { capture: true, passive: true })
  /** Does something in the game. Coins that come or go are heard. */
  const act = (f: (s: GameState) => ActionResult) => {
    const before = game.state?.coins
    const r = game.act(f)
    if (r.ok && game.state?.coins !== before) sound.play('coins')
    if (r.ok && Math.abs((game.state?.coins ?? 0) - (before ?? 0)) >= 300) sync?.changed(true)
    return r
  }
  const resting = h('div', { class: 'resting', 'aria-live': 'polite' }, 'Resting. Your birds are safe, and time is slow. Tap or press a key to carry on.')
  resting.hidden = true
  ui.append(resting)
  const talk = createTalk(Math.random)
  const dogTalk = createDogTalk(Math.random)
  /** A pup that nobody has looked at yet. */
  let newPup: string | null = null
  const bubble = createBubble(ui)
  let speaker = ''
  /** Where the open window begins, and the cards that lie over the garden: see `measure`. */
  let freeRight = innerWidth
  let cards: DOMRect[] = []
  /** Cages with chicks the player has not looked at yet. Opening a saved game can already add some. */
  const newChicks = new Set<string>()
  let awayReport: Parameters<typeof away.show>[0] | null = null
  let ready = false
  /** Keeps the online copy in step. Null in a game without accounts, and in a practice game. */
  let sync: Sync | null = null
  const speed = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('speed')) || 1 : 1
  const game = createGame({
    store: createSaveStore(storage, `${Date.now()}-${Math.random()}`),
    now: () => Date.now(),
    speed,
    onEvents: announce,
    onAway(r) {
      awayReport = awayReport ? joinReports(awayReport, r) : r
      for (const id of r.hatchedIn) newChicks.add(id)
      talk.cameBack()
      dogTalk.cameBack()
      // Before the garden is open, and while the news is read, it waits its turn.
      if (ready && panel !== 'start' && panel !== 'news' && panel !== 'account') open('away')
    },
    onGlance(r) {
      for (const id of r.hatchedIn) newChicks.add(id)
      if (r.hatched.length) toast.show(`${list(r.hatched)} hatched!`, false, 6000)
      const found = r.stickers.length ? stickerNews(r.stickers) : ''
      if (r.grown.length) toast.show(`${list(r.grown)} ${r.grown.length > 1 ? 'are' : 'is'} grown up. Sell or keep? ${found}`.trim(), false, 6000)
      else if (found) toast.show(found, false, 6000)
      if (r.dogsGrown.length) toast.show(`Your dog ${list(r.dogsGrown)} is grown up. Sell or keep?`, false, 6000)
    },
    onNotice: (text) => notices.add(text),
    onSaved() {
      if (ready) hud.flashSaved()
      if (!paused) sync?.changed()
    },
    onLostTurn: showPaused,
    onIdle(idle) {
      resting.hidden = !idle
      idling = idle
      hush()
    },
  })

  if (__ACCOUNTS__ && !practice)
    sync = createSync({
      // A tab that was overtaken by another one is silent.
      api: createApi(__ACCOUNTS__, (url, init) => (paused ? Promise.reject(new Error('paused')) : fetch(url, init))),
      storage,
      shelf: createShelf(storage, Date.now),
      now: Date.now,
      local: { state: () => game.state, replace: (s) => game.replace(s), clear: () => game.restart() },
      onChange: () => ready && showCloud(),
    })
  function showCloud() {
    const how = sync?.status() ?? 'off'
    hud.setCloud(how === 'off' ? null : how === 'sent' || how === 'waiting' ? how : 'no')
  }

  /** One message for everything that happened at once; the most serious is shown last, so it stays. */
  function announce(events: SimEvent[]) {
    const s = game.state
    // Worth sending at once.
    if (events.some((e) => ['laid', 'hatched', 'grown', 'pupBorn', 'dogGrown', 'sticker', 'died', 'snatched'].includes(e.type))) sync?.changed(true)
    for (const id of soundsOf(events)) if (id !== 'fox' || foxView) sound.play(id)
    const at = (birdId: string, name: string) => (s ? whereIs(s, birdId, name) : name)
    const cageIs = (id: string) => (s && s.cages.length > 1 ? ` in ${homeName(id)}` : '')
    const names = (type: 'grown' | 'died' | 'sick' | 'recovered') => events.flatMap((e) => (e.type === type ? [at(e.birdId, e.name)] : []))
    const verb = (n: string[], one: string, many: string) => `${list(n)} ${n.length > 1 ? many : one}`
    for (const e of events) {
      if (e.type === 'laid') {
        const c = game.state?.cages.find((x) => x.id === e.cageId)
        toast.show(`${(c && pairOf(c)?.mother.name) ?? 'Your bird'} laid 2 eggs${cageIs(e.cageId)}!`, false, 6000)
      }
      if (e.type === 'hatched') {
        toast.show(`${list(e.names)} hatched${cageIs(e.cageId)}!`, false, 6000)
        if (panel !== 'nest' || shown !== e.cageId) newChicks.add(e.cageId)
      }
    }
    const grown = names('grown')
    const found = events.flatMap((e) => (e.type === 'sticker' ? [e] : []))
    // A new color is told together with the bird that grew up, so that neither hides the other.
    const told = found.length ? stickerNews(found) : ''
    if (grown.length) toast.show(`${verb(grown, 'is', 'are')} grown up. Sell or keep? ${told}`.trim(), false, 6000)
    else if (told) toast.show(told, false, 6000)
    const well = names('recovered')
    if (well.length) toast.show(`${verb(well, 'is', 'are')} well again.`)
    for (const level of [50, 25] as const) {
      const weak = events.flatMap((e) => (e.type === 'healthWarning' && e.level === level ? [at(e.birdId, e.name)] : []))
      if (weak.length) toast.show(level === 25 ? `${verb(weak, 'is', 'are')} very weak!` : `${verb(weak, 'is', 'are')} unwell.`, true)
    }
    const sick = names('sick')
    if (sick.length) toast.show(`${verb(sick, 'is', 'are')} sick! Go and give medicine.`, true, 6000)
    if (foxView && events.some((e) => e.type === 'foxNear')) {
      world.rustle(10)
      toast.show('Something is moving in the bushes!', true, 6000)
    }
    // A fox that could not be fetched must not take birds unseen.
    if (events.some((e) => e.type === 'foxOut') && !foxView) game.act((s) => (scareFoxOff(s), { ok: true, message: '' }))
    if (events.some((e) => e.type === 'foxLeft' || e.type === 'snatched')) foxWas = false
    for (const e of events) {
      if (e.type === 'foxLeft') toast.show(e.why === 'dog' ? 'Your dog chased the fox away!' : 'The fox gave up and left.', false, 6000)
      if (e.type === 'snatched') notices.add(`The fox took ${e.name}!`)
    }
    const starved = events.flatMap((e) => (e.type === 'dogHungry' ? [e.name] : []))
    if (starved.length) toast.show(`${starved.length > 1 ? 'Your dogs are' : `Your dog ${starved[0]} is`} hungry. Put bones in the bowl.`, true, 6000)
    for (const e of events) {
      if (e.type === 'pupBorn') {
        newPup = e.dogId
        const pair = s && parentsOf(s)
        toast.show(`${pair ? `${pair.father.name} and ${pair.mother.name} have a pup!` : 'A pup was born!'} It is called ${e.name}.`, false, 6000)
      }
      if (e.type === 'dogGrown') toast.show(`Your dog ${e.name} is grown up. Sell or keep?`, false, 6000)
    }
    const died = names('died')
    if (died.length) toast.show(`${verb(died, 'has', 'have')} died.`, true, 6000)
    if (events.some((e) => e.type === 'gameOver') && panel !== 'account') open('over')
  }

  // --- The fox. It is fetched while the player settles in, long before its first visit.
  const foxStage = new THREE.Group()
  world.scene.add(foxStage)
  let foxView: FoxView | null = null
  function fetchFox() {
    loadFox(quality).then(
      (a) => {
        foxView = createFoxView(a)
        world.prepare(a.root)
        foxStage.add(foxView.root)
      },
      (e) => {
        console.error(e)
        setTimeout(fetchFox, 20_000)
      },
    )
  }
  fetchFox()
  let dogs: DogFamily | null = null
  let fetchingDog = false
  function fetchDog() {
    fetchingDog = true
    loadDogs(quality).then(
      (make) => {
        dogs = createDogFamily(make)
        if (game.state) dogs.sync(game.state.dogs, game.state.bowl)
        world.prepare(dogs.root)
        foxStage.add(dogs.root)
      },
      (e) => {
        console.error(e)
        // The rules still count the dog; its picture is tried again later.
        setTimeout(() => (fetchingDog = false), 20_000)
      },
    )
  }
  const sling = createSlingshot(world.scene)
  world.prepare(world.scene)
  /** There was a fox in the last picture, and nothing has been said about its leaving. */
  let foxWas = false
  const ahead = new THREE.Vector3()
  const shootAt = new THREE.Vector3()
  const hand = new THREE.Vector3()
  const foxOut = () => (foxView && game.state?.fox.visit) || null
  function shoot() {
    if (panel || !foxOut()) return
    game.touched()
    const { camera } = world
    camera.getWorldDirection(ahead)
    // Toward the middle of the view, at the fox's distance.
    const far = shootAt.copy(foxView!.position).sub(camera.position).dot(ahead)
    shootAt.copy(camera.position).addScaledVector(ahead, far > 1 ? far : 8)
    const [side, front] = [0.22, 0.35]
    hand.set(walker.x + Math.cos(rig.yaw) * side - Math.sin(rig.yaw) * front, 1.12, walker.z - Math.sin(rig.yaw) * side - Math.cos(rig.yaw) * front)
    // Right at the cage, the ball starts from the player instead of from inside it.
    if (SOLIDS.some((b) => hand.x > b.minX && hand.x < b.maxX && hand.z > b.minZ && hand.z < b.maxZ)) hand.set(walker.x, 1.12, walker.z)
    sling.shoot(hand, shootAt)
  }
  input.onShoot(shoot)
  const foxAlert = createFoxAlert(ui, { go: () => panel && open(null), shoot })
  /** How far to the right of straight ahead a place is. */
  function angleTo(x: number, z: number) {
    const [dx, dz] = [x - walker.x, z - walker.z]
    return Math.atan2(dx * Math.cos(rig.yaw) - dz * Math.sin(rig.yaw), -dx * Math.sin(rig.yaw) - dz * Math.cos(rig.yaw))
  }
  function foxFrame(dt: number) {
    const visit = foxOut()
    input.setShooting(!!visit && !panel)
    rig.aiming = !!visit && !panel
    const quiet = !!panel && WAITING.includes(panel)
    // The close-up of the birds is the slowest view, and the animals are not in it.
    const near = (foxStage.visible = !inside(panel))
    if (foxWas && !visit) toast.show('The fox ran off while you were away.', false, 6000)
    foxWas = !!visit
    if (foxView && !quiet) {
      foxView.sync(visit)
      if (visit?.left === null && foxView.arrived) game.act(foxArrived)
      const guarding = !!game.state && dogGuards(game.state)
      const avoid = [walker, ...(guarding ? [] : (dogs?.dogs ?? []).map((d) => d.position))]
      foxView.update(dt, { avoid, shown: near })
    }
    if (dogs && !quiet) dogs.update(dt, walker, visit ? foxView!.position : null, panel === 'dog', near)
    for (let n = sling.update(dt, visit && foxView!.position); n > 0; n--) {
      let gone = false
      const r = game.act((s) => {
        const hit = hitFox(s)
        gone = hit.gone
        return hit
      })
      if (!r.ok) break
      if (gone) foxWas = false
      foxView!.hit(gone)
      tell(r)
    }
    const angle = foxView ? angleTo(foxView.position.x, foxView.position.z) : 0
    // While the player reads or rests, the fox's time stands still.
    foxAlert.update(quiet || panel === 'over' || !resting.hidden ? null : foxOut(), angle, !panel)
  }

  // Nothing happens to the birds while the garden loads.
  game.setWaiting(true)
  const close = () => open(null)
  const hud = createHud(ui, { openCage: (id) => open('cage', id), openNest: (id) => open('nest', id), openDog: () => open('dog'), openSettings: () => open('settings'), openBook: () => open('book'), openGallery: () => open('gallery'), openToday: () => open('today'), interact: () => interact(), toggleView })
  const choose = createChoose(ui, { start: begin, preview: (g) => (chosen = g) }, recall(NAME_KEY) ?? '', install, sync ? () => openAccount('signin') : undefined)
  const startPanel = createStart(ui, {
    play(name) {
      if (!game.state) return
      fillScreen()
      game.state.playerName = name
      remember(NAME_KEY, name)
      goOn()
    },
  }, install)
  let hasNews = !!newsFor(recall(NEWS_KEY), !!game.state)
  /** The next window that is waiting, or the garden. */
  const goOn = () => open(afterStart({ over: !!game.state?.over, news: hasNews, away: !!awayReport }))
  const sawNews = () => {
    hasNews = false
    remember(NEWS_KEY, NEWS.id)
  }
  const news = createNews(ui, { close: () => (sawNews(), goOn()) }, NEWS.lines)
  const names = createNamesPanel(ui, {
    rename(id, name) {
      const r = game.act((s) => renameBird(s, id, name))
      tell(r)
      return r.ok
    },
    move: (birdId) => choosePlace({ birdId }, 'names'),
    back: () => open('cage'),
    close,
  })
  const book = createBook(ui, { quiz: () => open('quiz'), close }, TOPICS, FACTS)
  const gallery = createGallery(ui, { book: () => open('book'), close }, FACTS)
  const calendar = () => calendarDay(new Date())
  const todayPanel = createToday(ui, {
    gift: () => tell(heardAs('coins', game.act((s) => takeGift(s, calendar())))),
    take: (id) => tell(act((s) => takeGoal(s, id))),
    swap: (id) => tell(game.act((s) => swapGoal(s, id))),
    close,
  })
  /** How many goals were finished in the last look, so that a new one is heard. Null before the first look. */
  let finished: number | null = null
  const credits = createCredits(ui, { back: () => open('settings'), close }, CREDITS, __ACCOUNTS__ ? accountNotice() : undefined)
  /** Only made when the game has accounts, so that otherwise nothing of it is in the published files. */
  const account =
    __ACCOUNTS__ && sync
      ? createAccount(ui, {
          sync,
          shelf: createShelf(storage, Date.now),
          keys: { makeKey, makeCodeKey, makeCode, makeUid, canProtect, sum: () => [6 + Math.floor(Math.random() * 4), 3 + Math.floor(Math.random() * 7)] },
          local: () => game.state,
          on: {
            // What happened meanwhile waited, so that no rescue code vanished unseen.
            close: () => open(!game.state ? 'choose' : game.state.over ? 'over' : awayReport ? 'away' : null),
            reload: () => location.reload(),
            saveFile: () => saveFile(),
            saveAll: (all) => download(JSON.stringify(all, null, 1), 'bird-care-account.json'),
            picture: (nickname, code) => saveCodePicture(nickname, code, location.host),
          },
        })
      : null
  let accountPage: AccountPage = 'home'
  function openAccount(page: AccountPage) {
    accountPage = page
    open('account')
  }
  /** What was said already about the online game, so that it is not said again and again. */
  let told = ''
  /** Another phone took over, or the games went different ways: told in a quiet moment. */
  function tellAccount(s: GameState) {
    const status = sync?.status()
    const news = status === 'asks' || status === 'signedOut' ? status : sync?.codeOpen() ? 'code' : ''
    if (!news) return void (told = '')
    if (told === news || panel || s.over || s.fox.visit || !resting.hidden) return
    told = news
    openAccount(news === 'asks' ? 'which' : news === 'code' ? 'mine' : 'signedOut')
  }
  const quiz = createQuiz(ui, {
    draw: () => drawQuestion(game.state!, QUESTIONS),
    answer(q, choice) {
      let result = { right: choice === 0, coins: 0 }
      game.act((s) => {
        result = answerQuestion(s, q, choice)
        return { ok: true, message: '' }
      })
      if (result.right) sound.play('chime')
      return result
    },
    back: () => open('book'),
    close,
  })
  const heardAs = (id: SoundId, r: ActionResult) => {
    if (r.ok) sound.play(id)
    return r
  }
  /** Notes what was learned, and says what happened. */
  const learn = (step: GuideStep, r: ActionResult) => {
    if (r.ok && game.state?.guide) game.act((s) => (guideDid(s, step), r))
    tell(r)
  }
  const guide = createGuide(ui, { skip: () => void game.act((s) => (skipGuide(s), { ok: true, message: '' })), done: () => void game.act((s) => (guideDid(s, 'end'), { ok: true, message: '' })) }, touch)
  const picker = createHintPicker()
  const spotAt = new THREE.Vector3()
  /** Where a place in the garden is on the page, in pixels, or null when it is behind the viewer. */
  function toScreen(place: THREE.Vector3 | null): Point | null {
    if (!place) return null
    place.project(world.camera)
    return place.z > 1 ? null : { x: ((place.x + 1) / 2) * innerWidth, y: ((1 - place.y) / 2) * innerHeight }
  }
  let hintsOn = recall(HINTS_KEY) !== 'off'
  /** The card is leading to a window right now, which may scroll to the button. */
  let reveal = false
  /** A bird or a dog. */
  const keepIt = (id: string) => tell(game.act((s) => (id.startsWith('dog-') ? keepDog(s, id) : keepBird(s, id))))
  const hintCard = createHintCard(ui, {
    go(to) {
      if (!to.go) return
      reveal = true
      open(to.go.panel, to.go.cageId)
      reveal = false
    },
    keep: keepIt,
    later(key) {
      if (!game.state) return
      picker.putOff(key, game.state.day)
      refresh(game.state)
    },
  })
  /** The best thing to do now. The first-day guide and the fox come first. */
  function bestHint(s: GameState): Hint | null {
    if (!hintsOn || s.over || s.guide || s.fox.visit) return null
    return picker.pick(hintsFor(s, { newChicks: [...newChicks], near: homeToVisit(s, walker.x, (id) => placeOf(id).x), newPup }), s.day, performance.now())
  }
  /** The birds of that home say thank you. */
  const thanked = (cageId: string, occasion: Occasion, r: ActionResult) => {
    if (r.ok) talk.thank(cageId, occasion)
    return r
  }
  /** When a petted bird last called, so that quick touches do not make a noise. */
  let calledAt = 0
  function petOne(birdId: string, at: Point | null) {
    if (!game.act((s) => petBird(s, birdId)).ok) return
    if (at) petting.heart(at)
    talk.petted(birdId)
    const bird = shownCage()?.birds.find((b) => b.id === birdId)
    if (bird && performance.now() - calledAt > 1200) {
      calledAt = performance.now()
      sound.play(bird.breed, 0.8)
    }
    if (game.state) refresh(game.state)
  }
  let barkedAt = 0
  function petDog(id: string, at: Point | null) {
    if (at) petting.heart(at)
    dogs?.greet(id)
    dogTalk.petted(id)
    if (performance.now() - barkedAt < 1200) return
    barkedAt = performance.now()
    sound.play('dog', 0.3)
  }
  /** The dog that a touch is for, of those within so many meters. */
  function dogAt(at: Point, within: number): string | null {
    const places = (dogs?.dogs ?? []).flatMap(({ id, position }) => {
      if (Math.hypot(position.x - walker.x, position.z - walker.z) > within) return []
      const body = toScreen(dogs!.bodyOf(id, spotAt))
      return body ? [{ id, head: toScreen(dogs!.headOf(id, spotAt)) ?? body, body }] : []
    })
    return birdAt(at, places)
  }
  /** Touches on the close-up of the birds, and in the window of the dogs. */
  const petting = createPetting(canvas, ui, {
    pet(at) {
      if (panel === 'dog') {
        const dog = dogAt(at, Infinity)
        return dog ? petDog(dog, at) : undefined
      }
      const { life } = homeOf(homeKind(shown))
      const places = (shownCage()?.birds ?? []).flatMap((b) => {
        const body = toScreen(life.bodyOf(b.id, spotAt))
        return body ? [{ id: b.id, head: toScreen(life.headOf(b.id, spotAt)) ?? body, body }] : []
      })
      const id = birdAt(at, places)
      if (!id) return
      // A young one on the perch gets a heart too, so that its neighbor does not take the touch.
      if (shownCage()?.birds.find((b) => b.id === id)?.grown) petOne(id, at)
      else petting.heart(at)
    },
  })
  const cagePanel = createCagePanel(ui, {
    pet: (id) => petOne(id, headOnScreen(id)),
    feed: (id) => learn('feed', thanked(id, 'feed', heardAs('food', act((s) => refill(s, id, 'food'))))),
    water: (id) => learn('water', thanked(id, 'water', heardAs('water', act((s) => refill(s, id, 'water'))))),
    play(id) {
      const r = game.act((s) => play(s, id))
      if (r.ok) homeOf(homeKind(id)).life.giveTreat()
      learn('play', thanked(id, 'play', heardAs('wings', r)))
    },
    clean: (id) => learn('clean', thanked(id, 'clean', heardAs('clean', act((s) => collectDroppings(s, id))))),
    nest: () => open('nest'),
    names: () => open('names'),
    medicine: (id) => tell(thanked(shown, 'medicine', act((s) => giveMedicine(s, id)))),
    treat: (id) => tell(thanked(id, 'medicine', act((s) => treatCage(s, id)))),
    upgrades: () => open('upgrades'),
    go: (id) => open('cage', id),
    sellHome(cageId) {
      const r = act((s) => sellHome(s, cageId))
      if (r.ok && game.state) {
        const { cages } = game.state
        full.follow(whichCage(null, walker.x, full.id, cages.map((c) => c.id)), cages)
        open(null, 'cage-1')
      }
      tell(r)
    },
    bringIn: (cageId) => choosePlace({ cageId }, 'cage'),
    shop: () => open('shop'),
    close,
  })
  const upgrades = createUpgrades(ui, { buy: (cageId, item) => tell(act((s) => buyItem(s, cageId, item))), sell: (cageId, item) => tell(act((s) => sellItem(s, cageId, item))), back: () => open('cage'), close })
  const nestPanel = createNestPanel(ui, {
    sell: () => open('selling'),
    shop: () => open('shop'),
    moveIn: (id) => tell(act((s) => moveIn(s, id))),
    move: (birdId) => choosePlace({ birdId }, 'nest'),
    back: () => open('cage'),
    close,
  })
  const supplies = createSupplies(ui, { buy: (item) => tell(act((s) => buy(s, item))), takeHelp: () => tell(act(takeHelp)), takeMate(id) {
      const r = act((s) => takeMate(s, id))
      tell(r)
      // Its sticker is told right after, and must not wipe this out.
      if (r.ok) toast.show(r.message, false, 6000)
    }, buyDog: (sex) => tell(act((s) => buyDog(s, sex))), buyCage(kind) {
      const r = act((s) => buyCage(s, kind))
      // While the shop is open is a good moment to make the first aviary.
      if (r.ok) homeOf(kind)
      tell(r)
    }, buyIncubator: () => tell(act(buyIncubator)), buyEggs: (breed) => tell(act((s) => buyEggs(s, breed))), close })
  const incubatorPanel = createIncubatorPanel(ui, { shop: () => open('shop'), close })
  const movePanel = createMovePanel(ui, {
    move(birdId, cageId) {
      const r = game.act((s) => moveBird(s, birdId, cageId))
      // The bird is seen in its new home.
      if (r.ok) open('cage', cageId)
      tell(heardAs('wings', r))
    },
    back: () => open(cameFrom),
    close,
  })
  let moving: MoveFor = { birdId: '' }
  let cameFrom: Panel = 'cage'
  function choosePlace(what: MoveFor, from: Panel) {
    moving = what
    cameFrom = from
    open('move')
  }
  const dogPanel = createDogPanel(ui, {
    fill() {
      const r = act(fillBowl)
      if (r.ok) dogTalk.thanked()
      tell(heardAs('food', r))
    },
    shop: () => open('shop'),
    rename(id, name) {
      const r = game.act((s) => renameDog(s, id, name))
      tell(r)
      return r.ok
    },
    sell: (id) => tell(act((s) => sellDog(s, id))),
    keep: keepIt,
    pet: (id) => petDog(id, toScreen(dogs?.headOf(id, spotAt) ?? null)),
    // Typing costs no time.
    editing: (on) => panel === 'dog' && game.setWaiting(on),
    close,
  })
  const selling = createSelling(ui, { sellDroppings: () => learn('sell', act(sellDroppings)), sellEgg: (id) => tell(act((s) => sellEgg(s, id))), sellBird: (id) => tell(act((s) => sellBird(s, id))), keepBird: keepIt, close })
  const away = createAwaySummary(ui, {
    goFeed() {
      const s = game.state
      open('cage', (s && (alertsFor(s).find((a) => a.cageId)?.cageId ?? s.cages.find((c) => c.birds.length)?.id)) ?? 'cage-1')
    },
    close,
  })
  const over = createGameOver(ui, { restart: startOver })
  const settings = createSettings(
    ui,
    {
      quality(q) {
        if (!remember(QUALITY_KEY, q)) return toast.show('This browser would not remember that choice.', true)
        game.hide()
        location.reload()
      },
      sound(setting, settled) {
        const set = sound.set(setting)
        if (!settled) return
        remember(SOUND_KEY, JSON.stringify(setting))
        // A sample, so the player hears how loud it is.
        void set.then(() => sound.play('coins'))
      },
      fullScreen: () => (document.fullscreenElement ? void document.exitFullscreen().catch(() => {}) : fillScreen()),
      credits: () => open('credits'),
      news: () => open('news'),
      restart: startOver,
      saveFile,
      loadFile(text) {
        const state = readSaveFile(text)
        if (!state) return toast.show('That file is not a Bird Care save, or it is damaged. Your game has not changed.', true, 5000)
        const undo = sync?.replaced('You loaded a file')
        if (!game.replace(state)) {
          undo?.()
          return toast.show('This browser could not store that game. Your own game has not changed.', true, 5000)
        }
        location.reload()
      },
      close,
    },
    quality,
    heard,
    // From the home screen it is always full screen.
    !installed && !!document.documentElement.requestFullscreen,
    install,
    {
      on: hintsOn,
      set(on) {
        hintsOn = on
        remember(HINTS_KEY, on ? 'on' : 'off')
        if (game.state) refresh(game.state)
      },
    },
    sync ? () => openAccount('mine') : undefined,
  )
  function download(text: string, name: string) {
    const link = h('a', { download: name, href: URL.createObjectURL(new Blob([text], { type: 'application/json' })) })
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }
  function saveFile() {
    if (!game.state) return
    download(writeSaveFile(game.state, Date.now()), `bird-care-day-${Math.floor(game.state.day) + 1}.json`)
    toast.show('Your save file is in your downloads.')
  }
  const windows = { account: { show: () => account?.open(accountPage), hide: () => account?.hide() }, today: todayPanel, choose, start: startPanel, book, quiz, gallery, credits, news, dog: dogPanel, incubator: incubatorPanel, shop: supplies, selling, over, settings }

  /** The windows that follow the game while they are open. */
  const live = { today: { update: (s: GameState) => todayPanel.update(s, calendar()) }, cage: cagePanel, nest: nestPanel, upgrades, names, move: movePanel, incubator: incubatorPanel, start: startPanel, quiz, gallery, shop: supplies, dog: dogPanel, selling, over }

  function open(next: Panel | null, cageId = shown) {
    // Reading, typing and choosing cost no time.
    const wasOver = game.state?.over
    game.setWaiting(!!next && WAITING.includes(next))
    toast.hold(next === 'gallery' || next === 'book' || next === 'quiz' || next === 'credits' || next === 'news' || next === 'account')
    // Settling the time up to now can end the game, which opens its own window.
    if (!wasOver && game.state?.over && next !== 'over') return
    const before = shotFor(panel)
    if (shown !== cageId) insideFor = 0
    shown = cageId
    if (panel === 'cage') cagePanel.hide()
    else if (panel === 'nest') nestPanel.hide()
    else if (panel === 'names') names.hide()
    else if (panel === 'upgrades') upgrades.hide()
    else if (panel === 'move') movePanel.hide()
    else if (panel === 'away') {
      away.hide()
      if (next !== 'away') awayReport = null
    }
    else if (panel) windows[panel].hide()
    panel = next
    if (next === 'cage') {
      cagePanel.open(shown)
      if (game.state?.guide) guideDid(game.state, 'open')
    }
    else if (next === 'names') names.open(shown)
    else if (next === 'upgrades') upgrades.open(shown)
    else if (next === 'move') movePanel.open(moving)
    else if (next === 'nest') {
      newChicks.delete(shown)
      nestPanel.open(shown)
    }
    else if (next === 'away') {
      if (awayReport) away.show(awayReport)
    } else if (next) windows[next].show()
    else canvas.focus({ preventScroll: true })
    if (game.state) refresh(game.state)
    if (ofCage(next) && game.state) full.follow(shown, game.state.cages)
    const shot = shotFor(next)
    if (shot || before) rig.focus(shot)
    dress()
    input.setEnabled(!next)
    if (next) hud.hide()
    else hud.show()
  }

  /** Shows and hides parts of the cage for the view of it. */
  function dress() {
    const close = closeUp(panel)
    for (const [kind, home] of Object.entries(homes)) {
      const here = kind === homeKind(shown)
      home.view.setFrontVisible(!(here && ofCage(panel)) || panel === 'nest')
      home.view.setItemsVisible(!(here && close))
      home.life.setAttention(here && close)
      home.life.setNestOpen(here && panel === 'nest')
    }
    world.setCalmShadows(close)
    world.setBushVisible(!ofCage(panel))
  }

  function refresh(s: GameState) {
    for (const id of newChicks) if (!s.cages.find((c) => c.id === id)?.birds.some((b) => !b.grown)) newChicks.delete(id)
    placeCages(s.cages.map((c) => c.id))
    incubatorView.sync(s.incubator)
    const hint = bestHint(s)
    hintCard.update(panel || !resting.hidden ? null : hint)
    const goals = goalsReady(s)
    if (finished !== null && goals > finished) sound.play('chime')
    finished = goals
    hud.update(s, [...newChicks], hint?.key, goals + (giftReady(s, calendar()) ? 1 : 0))
    // Only the open window: with six full cages the others would cost a slow phone too much.
    if (panel && panel in live) live[panel as keyof typeof live].update(s)
    outline(ui, hint?.go?.step && hint.go.panel === panel && (!hint.go.cageId || hint.go.cageId === shown) ? hint.go.step : null, reveal)
    measure()
    petting.setOn(panel === 'dog' || (panel === 'cage' && closeUp(panel)))
    if (s.dogs.length && !dogs && !fetchingDog) fetchDog()
    dogs?.sync(s.dogs, s.bowl)
    if (panel === 'dog') {
      newPup = null
      if (!s.dogs.length) open(null)
    }
    full.sync(s.cages)
    // The view widens or closes in when a bird grows up, arrives, leaves or dies.
    if ((panel === 'cage' || panel === 'names' || panel === 'move') && framed !== grownBirds()) {
      rig.focus(shotFor(panel))
      dress()
    }
    framed = grownBirds()
  }

  function toggleView() {
    rig.toggle()
    remember(VIEW_KEY, rig.view)
  }
  if (recall(VIEW_KEY) === 'first') rig.toggle()

  // --- Starting and starting over
  let chosen: Gender = 'girl'
  function begin(gender: Gender, view: 'first' | 'third', name: string) {
    fillScreen()
    remember(NAME_KEY, name)
    game.start(gender, name)
    // To someone new nothing is new.
    sawNews()
    game.act((s) => (startGuide(s), { ok: true, message: '' }))
    if (practice) {
      const s = game.state!
      Object.assign(s, { coins: 30_000, day: 4 })
      s.fox.comesOn = 4.4
      // One goal is nearly done, to try the coins and the sound.
      s.goals.now[0].count = 4
      // Two dogs, a pup in a minute, and bones for them.
      buyDog(s, 'male')
      buyDog(s, 'female')
      Object.assign(s, { coins: 30_000, bowl: 6, pup: 0.9 })
      s.stock.bones = 10
    }
    if (rig.view !== view) toggleView()
    Object.assign(walker, { x: 0.9, z: 3.1, yaw: Math.PI, speed: 0 })
    rig.yaw = 0
    open(null)
    toast.show(touch ? `Welcome, ${name}! Slide your left thumb to walk. Slide your right thumb to look.` : `Welcome, ${name}! Walk with W, A, S and D. Drag to look. Press E to open things.`, false, 7000)
  }
  function startOver() {
    // The former game stays online, and on this phone, for a while.
    sync?.replaced('You started over')
    game.restart()
    location.reload()
  }
  const spots = (): Spot[] => [
    ...SPOTS,
    ...(game.state?.cages ?? []).map((c) => ({ id: c.id as `${HomeKind}-${number}`, x: placeOf(c.id).x, z: 1.1 })),
    ...(game.state?.dogs.length ? [DOG_SPOT] : []),
    ...(game.state?.incubator ? [INCUBATOR_SPOT] : []),
  ]
  /** `at` is where the garden was tapped. A dog that is near and under the finger comes before the things behind it. */
  function interact(at?: Point) {
    if (panel) return
    const dog = at && !foxOut() ? dogAt(at, 3) : null
    if (dog) return petDog(dog, at!)
    const spot = nearestSpot(walker, spots())
    if (spot === 'shop' || spot === 'selling' || spot === 'dog' || spot === 'incubator') open(spot)
    else if (spot) open('cage', spot)
  }
  input.onInteract(interact)
  input.onToggleView(toggleView)
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(type, () => game.touched(), { capture: true, passive: true })

  // --- Only the newest tab plays
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('bird-care') : null
  tabs?.addEventListener('message', (e) => {
    if (e.data === 'opened') game.pauseForOtherTab()
  })
  function showPaused() {
    paused = true
    hush()
    ui.append(h('div', { class: 'paused', role: 'dialog', 'aria-label': 'Paused' }, h('h2', {}, 'The game is open in another tab'), h('p', {}, 'Only one can play at a time.'), button('Play here', () => location.reload(), 'main')))
  }
  tabs?.postMessage('opened')

  // --- Phones are played sideways. Held upright, the game waits and time is slow.
  const page = document.documentElement
  const lock = (screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined)?.lock
  const canTurn = !!page.requestFullscreen && !!lock
  const phone = isPhone({ touch, width: screen.width, height: screen.height })
  /** Browsers allow this only while a tap or a key is handled, so it goes with the button that starts the game. */
  function fillScreen() {
    if (canTurn && phone) return void turnScreen()
    if (!page.requestFullscreen || document.fullscreenElement) return
    // Where the browser allows it, Escape still closes a window first. Holding it down leaves the full screen.
    const keys = (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard
    page.requestFullscreen({ navigationUI: 'hide' }).then(() => keys?.lock?.(['Escape'])).catch(() => {})
  }
  let turning = false
  async function turnScreen() {
    if (turning) return
    turning = true
    try {
      if (!document.fullscreenElement) await page.requestFullscreen({ navigationUI: 'hide' })
      await lock!.call(screen.orientation, 'landscape')
    } catch {
      // The phone would not, so the player turns it by hand.
    }
    turning = false
  }
  const sideways = createSideways(ui, { canTurn, turn: turnScreen })
  // The first tap also hides the browser bars, which take a third of a sideways phone.
  if (phone && canTurn) addEventListener('click', () => void turnScreen(), { once: true })
  const wakeUp = () => {
    if (!document.hidden && !upright) game.reveal()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.hide()
      if (!paused) void sync?.leaving()
    } else wakeUp()
    hush()
  })
  addEventListener('pagehide', () => {
    game.hide()
    if (!paused) void sync?.leaving()
  })
  if (sync) {
    addEventListener('online', () => void (paused || sync?.back()))
    setInterval(() => void (paused || sync?.tick()), 20_000)
  }
  addEventListener('pageshow', wakeUp)
  const fit = () => {
    const turn = needsTurning({ touch, width: innerWidth, height: innerHeight })
    if (turn !== upright) {
      upright = turn
      if (upright) {
        sideways.show()
        game.hide()
      } else {
        sideways.hide()
        wakeUp()
      }
      hush()
    }
    world.resize(innerWidth, innerHeight)
    const shot = shotFor(panel)
    if (shot) rig.focus(shot)
  }
  addEventListener('resize', fit)
  fit()

  // --- The joystick is drawn where the thumb goes down
  const knob = h('i')
  const stick = h('div', { class: 'stick', 'aria-hidden': 'true' }, knob)
  stick.hidden = !touch
  ui.prepend(stick)
  function drawStick() {
    if (!touch) return
    stick.hidden = !!panel
    const s = input.stick
    stick.classList.toggle('idle', !s)
    const reach = s ? Math.min(1, JOYSTICK.radius / Math.max(1, Math.hypot(s.dx, s.dy))) : 0
    // With no thumb down it rests where the style sheet puts it, clear of any notch.
    stick.style.left = s ? `${s.x}px` : ''
    stick.style.top = s ? `${s.y}px` : ''
    knob.style.transform = s ? `translate(${s.dx * reach}px, ${s.dy * reach}px)` : ''
  }

  if (game.state) await person(game.state.gender)
  else {
    await Promise.all([person('girl'), person('boy')])
    // Birds are shown on the first screen too, before there is a game.
    full.sync(newGame('girl').cages)
  }
  if (game.state?.cages.some((c) => homeKind(c.id) === 'aviary')) homeOf('aviary')
  loading.step(4, STEPS)
  // After loading, newborn chicks are worth another look.
  if (game.state) for (const c of game.state.cages) if (c.birds.some((b) => !b.grown && chickStage(b.ageDays) === 'hatchling')) newChicks.add(c.id)
  ready = true
  showCloud()
  void sync?.start()
  if (!game.state && sync?.status() === 'asks') openAccount('which')
  else if (!game.state) open('choose')
  else if (game.state.over) open('over')
  else open('start')

  /** Where a bird's head is on the screen, in pixels, or null when it cannot be seen. */
  function headOnScreen(birdId: string): { x: number; y: number } | null {
    const at = toScreen(homeOf(homeKind(full.id)).life.headOf(birdId, spotAt))
    const [side, end] = [innerWidth * 0.01, innerHeight * 0.01]
    return at && at.x >= side && at.x <= innerWidth - side && at.y >= end && at.y <= innerHeight - end && at.x < freeRight ? at : null
  }
  /** The same for a dog. */
  function dogOnScreen(id: string) {
    const at = toScreen(dogs?.headOf(id, spotAt) ?? null)
    return at && at.x > 0 && at.x < freeRight && at.y > 0 && at.y < innerHeight ? at : null
  }
  /** Where the cage window begins (on a tall screen it is below the birds), and where the cards are. Asking the page for places is slow, so it is done a few times a second, and not for each picture. */
  function measure() {
    const window = panel === 'cage' ? cagePanel.el : panel === 'dog' ? dogPanel.el : null
    freeRight = window && aspect() >= 1 ? window.offsetLeft : innerWidth
    cards = bubble.showing ? [...ui.querySelectorAll('.status, .guide, .alerts')].map((el) => el.getBoundingClientRect()).filter((r) => r.height) : []
  }
  /** Under the cards that lie over the place where a bubble would go. */
  function freeTop(x: number) {
    return cards.reduce((top, r) => (r.left < x + 130 && r.right > x - 130 ? Math.max(top, r.bottom) : top), 0) + 6
  }
  function talkFrame(dt: number) {
    const s = game.state
    const quiet = !s || s.over || !!s.fox.visit || !resting.hidden || (panel !== null && panel !== 'cage')
    const cage = s?.cages.find((c) => c.id === full.id) ?? null
    const place = placeOf(full.id)
    const said = talk.update(dt, {
      cage,
      distance: panel === 'cage' ? 0 : Math.hypot(walker.x - place.x, Math.max(0, walker.z - place.z - HOME_FRONT)),
      name: s?.playerName ?? '',
      hour: new Date().getHours(),
      // While a home is being filled bird by bird, or the view still moves, those not there yet are left out.
      seen: quiet || !cage ? [] : cage.birds.filter((b) => headOnScreen(b.id)).map((b) => b.id),
      quiet,
    })
    if (said) {
      speaker = said.birdId
      bubble.say(said.text)
      measure()
      if (said.call) sound.play(said.call, 0.8)
    }
    const hushed = !s || s.over || !!s.fox.visit || !resting.hidden || (panel !== null && panel !== 'dog')
    const woof = dogTalk.update(dt, {
      // Only those in the picture, or their words would be lost.
      dogs: hushed || !dogs?.root.visible ? [] : s.dogs.flatMap((d) => {
        const at = dogs!.dogs.find((x) => x.id === d.id)?.position
        return at && dogOnScreen(d.id) ? [{ id: d.id, distance: panel === 'dog' ? 0 : Math.hypot(at.x - walker.x, at.z - walker.z), pup: !isGrownDog(d), hungry: d.food < CONFIG.dog.guardsAt }] : []
      }),
      name: s?.playerName ?? '',
      quiet: hushed,
      taken: bubble.showing,
      love: !!s && loveBlock(s) === null,
    })
    if (woof) {
      speaker = woof.dogId
      bubble.say(woof.text)
      measure()
    }
    if (speaker.startsWith('dog-') ? hushed : quiet) bubble.hide()
    if (!bubble.showing) return
    const at = speaker.startsWith('dog-') ? dogOnScreen(speaker) : headOnScreen(speaker)
    bubble.place(at, { left: 8, right: freeRight - 8, top: at ? freeTop(at.x) : 8, bottom: innerHeight - 8 })
  }

  /** Hearts between two dogs that are happy together, every few seconds. */
  let heartIn = 4
  function loveFrame(dt: number) {
    heartIn -= dt
    const s = game.state
    if (heartIn > 0 || !s || !dogs?.root.visible || s.fox.visit || !resting.hidden || (panel !== null && panel !== 'dog') || loveBlock(s) !== null) return
    heartIn = 5 + Math.random() * 4
    const { mother, father } = parentsOf(s)!
    for (const { id } of [mother, father]) {
      const at = dogOnScreen(id)
      const there = dogs.dogs.find((d) => d.id === id)?.position
      if (at && there && Math.hypot(there.x - walker.x, there.z - walker.z) < 8) petting.heart(at)
    }
  }

  const body = new THREE.Vector3()
  const birdsAt = new THREE.Vector3()
  let last = performance.now()
  let sinceRefresh = 0
  function frame(now: number) {
    // A paused tab stops drawing, to save the battery.
    if (paused) return
    requestAnimationFrame(frame)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (upright) return
    // A thumb held still on the joystick sends no events, but the player is there.
    if (input.move.x || input.move.y) game.touched()
    game.frame()
    const look = input.takeLook()
    if (!panel) stepWalker(walker, input.move, rig.yaw, dt, SOLIDS, WALK_AREA)
    else walker.speed = 0
    rig.update(walker, look, SOLIDS, dt)

    const choosing = panel === 'choose'
    for (const [g, p] of people) {
      const mine = game.state?.gender === g
      const close = world.camera.position.distanceTo(body.set(walker.x, 1.2, walker.z)) < 0.65
      p.setVisible(choosing || (mine && !(rig.view === 'first' && !panel) && !close && panel !== 'cage' && panel !== 'nest' && panel !== 'names' && panel !== 'move' && panel !== 'upgrades' && panel !== 'incubator' && panel !== 'dog'))
      if (choosing) {
        const x = g === 'girl' ? -0.42 : 0.42
        const z = 1.75 + (g === chosen ? 0.3 : 0)
        const step = Math.min(1, dt * 5)
        p.root.position.set(x, 0.035, p.root.position.z ? p.root.position.z + (z - p.root.position.z) * step : z)
        p.root.rotation.y = g === 'girl' ? 0.12 : -0.12
        p.setSpeed(0)
      } else if (mine) {
        // The paving is a little higher than the lawn.
        p.root.position.set(walker.x, walker.z < 1.45 ? 0.035 : 0, walker.z)
        p.root.rotation.y = walker.yaw
        p.setSpeed(walker.speed)
      }
      if (p.root.visible) p.update(dt)
    }
    foxFrame(dt)
    if (game.state) {
      const { cages } = game.state
      // It changes places only while the player stands still, or for a window: that is a moment of extra work.
      if (walker.speed === 0) full.follow(whichCage(ofCage(panel) ? shown : null, walker.x, full.id, cages.map((c) => c.id)), cages)
      full.step(cages)
    }
    // The other cages stay in sight until the view has moved in, and then rest.
    insideFor = inside(panel) ? insideFor + dt : 0
    far.root.visible = insideFor < 0.5
    far.update(dt)
    incubatorView.update(dt)
    const { view, life } = homeOf(homeKind(full.id))
    birdsAt.copy(view.perchSeats[0].position).add(view.root.position)
    // Large birds show their feathers from farther away.
    life.setDistance(world.camera.position.distanceTo(birdsAt) / view.size)
    life.update(dt)
    const nobody = panel === 'choose' || panel === 'start' || panel === 'book' || panel === 'quiz' || panel === 'gallery' || panel === 'today' || panel === 'credits' || panel === 'news' || panel === 'account' || panel === 'over' || !resting.hidden
    const barking = !nobody && foxOut() && game.state && dogGuards(game.state) ? dogs?.dogs.filter((d) => d.move === 'bark' || d.move === 'run') : null
    for (const c of calls.update(dt, {
      cage: nobody ? null : (game.state?.cages.find((c) => c.id === full.id) ?? null),
      distance: world.camera.position.distanceTo(birdsAt),
      nestOpen: panel === 'nest',
      dogBarks: barking?.length ? Math.min(...barking.map((d) => world.camera.position.distanceTo(body.set(d.position.x, 0.5, d.position.z)))) : null,
    }))
      sound.play(c.id, c.volume)

    sinceRefresh += dt
    if (game.state && sinceRefresh > 0.2) {
      sinceRefresh = 0
      refresh(game.state)
      // Not in refresh, which runs in the middle of opening a window.
      if (sync && game.state) tellAccount(game.state)
      hud.setSpot(panel ? null : nearestSpot(walker, spots()))
    }
    drawStick()
    const goal = guide.walk === 'selling' ? SELLING_X : guide.walk && game.state ? placeOf(homeToVisit(game.state, walker.x, (id) => placeOf(id).x)).x : 0
    guide.update(game.state, panel, angleTo(goal, 0.3), shown)
    talkFrame(dt)
    loveFrame(dt)
    world.render(dt)
  }
  requestAnimationFrame(frame)
  loading.step(STEPS, STEPS)
  loading.close()
  // The garden is open first; the sounds follow.
  void sound.load().then(() => keepOffline(worker))
  if (import.meta.env.DEV) Object.assign(window, { world, game, walker, rig, open, homeOf, shoot, fox: () => foxView, dogs: () => dogs })
}

run().catch((e) => {
  console.error(e)
  loading.el.className = 'paused'
  loading.el.replaceChildren(h('h2', {}, 'The garden could not open'), h('p', {}, loadProblem(e, navigator.onLine)), button('Try again', () => location.reload(), 'main'))
})
