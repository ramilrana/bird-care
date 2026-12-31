import { expect, test } from 'vitest'
import { advance } from '../sim/advance'
import { newGame } from '../sim/newGame'
import { readSaveFile, writeSaveFile } from './file'

test('a game written to a file comes back the same', () => {
  const s = newGame('boy', 7)
  Object.assign(s, { coins: 812, playerName: 'Ana' })
  expect(readSaveFile(writeSaveFile(s, 1000))).toEqual(s)
})
test('a file from an earlier version is upgraded', () => {
  const s = JSON.parse(writeSaveFile(newGame('girl'), 1))
  s.state.version = 2
  delete s.state.playerName
  delete s.state.quiz
  expect(readSaveFile(JSON.stringify(s))).toMatchObject({ version: 10, playerName: '' })
})
test.each([
  ['nothing', ''],
  ['a letter', 'Dear aunt'],
  ['a cut-off file', writeSaveFile(newGame('girl'), 1).slice(0, 200)],
  ['a file from another game', JSON.stringify({ app: 'chess', state: newGame('girl') })],
  ['a file from a newer version', JSON.stringify({ app: 'bird-care', state: { ...newGame('girl'), version: 99 } })],
  ['a huge file', `{"app":"bird-care","x":"${'a'.repeat(3_000_000)}"}`],
])('%s is refused', (_, text) => expect(readSaveFile(text)).toBeNull())
const FAMILY = [['Buddy', 'male', false, 24], ['Bella', 'female', false, 30], ['Max', 'male', true, 3]].map(([name, sex, born, ageDays], i) => ({ id: `dog-${50 + i}`, name, sex, born, ageDays, food: 80, kept: false }))
/** Puts three dogs in a game. */
const family = (s: any) => ((s.nextId = 60), (s.bowl = 8), (s.dogs = structuredClone(FAMILY)))
const tampered = (change: (s: any) => void) => {
  const file = JSON.parse(writeSaveFile(newGame('girl'), 1))
  change(file.state)
  return JSON.stringify(file)
}
test.each([
  ['thousands of birds', (s: any) => (s.cages[0].birds = Array.from({ length: 2000 }, (_, i) => ({ ...s.cages[0].birds[0], id: `bird-${i}`, name: `B${i}` })))],
  ['two birds with one id', (s: any) => (s.cages[0].birds[1].id = 'bird-1')],
  ['a number that would repeat ids', (s: any) => (s.nextId = 1)],
  ['a color that does not exist', (s: any) => (s.cages[0].birds[0].look = 'constructor')],
  ['an unknown cage', (s: any) => (s.cages[0].id = 'shed')],
  ['a hundred cages', (s: any) => (s.cages = Array.from({ length: 100 }, (_, i) => ({ ...s.cages[0], id: `cage-${i + 1}`, birds: [] })))],
  ['a nameless bird', (s: any) => (s.cages[0].birds[0].name = '  ')],
  ['an endless player name', (s: any) => (s.playerName = 'a'.repeat(5000))],
  ['a quiz that never pays again', (s: any) => (s.quiz.lastPaidDay = 1e9)],
  ['a bottomless bird', (s: any) => (s.cages[0].birds[0].hunger = 1e308)],
  ['an item that does not exist', (s: any) => (s.cages[0].items = ['piano'])],
  ['the same item twice', (s: any) => (s.cages[0].items = ['swing', 'swing'])],
  ['a second helping without a second feeder', (s: any) => (s.cages[0].feeder = 5)],
  ['a fox hit nine times', (s: any) => (s.fox.visit = { cageId: 'cage-1', left: 0.5, hits: 9, guarded: 0, out: 0 })],
  ['a fox that waits for ever', (s: any) => (s.fox.visit = { cageId: 'cage-1', left: 1e5, hits: 0, guarded: 0, out: 0 })],
  ['a fox that never comes', (s: any) => (s.fox.comesOn = 1e9)],
  ['a dog that is never hungry', (s: any) => family(s)[0].food = 1e6],
  ['two bought dogs of one sex', (s: any) => family(s)[1].sex = 'male'],
  ['two dogs born here', (s: any) => (family(s)[0].born = true)],
  ['two dogs with one id', (s: any) => (family(s)[1].id = 'dog-50')],
  ['a dog with the id of a bird', (s: any) => (family(s)[1].id = 'bird-1')],
  ['a dog with an untidy name', (s: any) => (family(s)[1].name = '  Bella ')],
  ['too many bones for one dog', (s: any) => ((s.dogs = family(s).slice(0, 1)), (s.bowl = 8))],
  ['a dog that was bought as a pup', (s: any) => (family(s)[0].ageDays = 2)],
  ['an overfull bowl', (s: any) => (s.bowl = 6)],
  ['an endless sickness', (s: any) => (s.cages[0].birds[0].sickDays = 9)],
  ['half a dropping in the basket', (s: any) => (s.cages[0].basket = 1.5)],
  ['an endless basket', (s: any) => (s.cages[0].basket = 1e9)],
  ['a sticker that does not exist', (s: any) => s.album.push('dodo-pink')],
  ['a goal that rests for ever', (s: any) => (s.goals.rest = { pet5: 1e6 })],
  ['a sticker twice', (s: any) => s.album.push('lovebird-green')],
  ['a bird petted for ever', (s: any) => (s.cages[0].birds[0].petting = { day: 0, times: 3 })],
  ['a bird petted tomorrow', (s: any) => (s.cages[0].birds[0].petting = { day: 5, times: 1 })],
  ['an overfull feeder', (s: any) => (s.cages[0].feeder = 1e6)],
])('a file with %s is refused', (_, change) => expect(readSaveFile(tampered(change))).toBeNull())
test('a second feeder may hold 8', () => {
  const s = newGame('girl')
  Object.assign(s.cages[0], { items: ['feeder2'], feeder: 8 })
  expect(readSaveFile(writeSaveFile(s, 1))).toEqual(s)
})
test('every game the rules can make passes the same check', () => {
  const s = newGame('girl', 11)
  for (let i = 0; i < 400; i++) {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4 })
    for (const b of s.cages[0].birds) b.happiness = 100
    if (i % 90 === 89) s.cages[0].birds.splice(3)
    advance(s, 0.05)
    expect(readSaveFile(writeSaveFile(s, 1)), `step ${i}`).not.toBeNull()
  }
})

// --- Several cages and the incubator
/** Six cages, one of budgies, one waiting for the cockatiels in the incubator. */
const big = () => {
  const s = newGame('girl') as any
  const [first] = s.cages
  for (let n = 2; n <= 6; n++) s.cages.push({ ...structuredClone(first), id: `cage-${n}`, birds: [] })
  s.cages[1].birds = first.birds.map((b: any, i: number) => ({ ...b, id: `bird-${10 + i}`, name: `B${i}`, breed: 'budgie', look: 'budgie-blue', original: false }))
  s.raised = ['budgie']
  s.incubator = { eggs: { breed: 'cockatiel', cageId: 'cage-3', progress: 0.5, pair: [{ id: 'egg-20', sex: 'male', look: 'cockatiel-grey', progress: 0 }, { id: 'egg-21', sex: 'female', look: 'cockatiel-pearl', progress: 0 }] } }
  s.nextId = 30
  return s
}
test('a game with six cages and a full incubator comes back the same', () => {
  const s = big()
  expect(readSaveFile(writeSaveFile(s, 1))).toEqual(s)
  s.incubator = { eggs: null }
  expect(readSaveFile(writeSaveFile(s, 1))).toEqual(s)
})
test.each([
  ['a seventh cage', (s: any) => s.cages.push({ ...s.cages[5], id: 'cage-7' })],
  ['two cages with one id', (s: any) => (s.cages[5].id = 'cage-1')],
  ['no cages', (s: any) => (s.cages = [])],
  ['two species in one cage', (s: any) => s.cages[1].birds.push({ ...s.cages[0].birds[0], id: 'bird-12', name: 'X' })],
  ['a bird of the wrong color for its species', (s: any) => (s.cages[1].birds[0].look = 'lovebird-green')],
  ['an unknown species', (s: any) => (s.cages[1].birds[0].breed = 'dodo')],
  ['seven birds in one cage', (s: any) => (s.cages[1].birds = Array.from({ length: 7 }, (_, i) => ({ ...s.cages[1].birds[0], id: `bird-${10 + i}`, name: `B${i}` })))],
  ['incubator eggs for a cage that is not there', (s: any) => (s.incubator.eggs.cageId = 'cage-9')],
  ['incubator eggs for a cage with birds', (s: any) => (s.incubator.eggs.cageId = 'cage-2')],
  ['an incubator egg with a used id', (s: any) => (s.incubator.eggs.pair[0].id = 'egg-21')],
  ['three incubator eggs', (s: any) => s.incubator.eggs.pair.push({ ...s.incubator.eggs.pair[0], id: 'egg-22' })],
  ['incubator eggs of two species', (s: any) => (s.incubator.eggs.pair[0].look = 'budgie-blue')],
  ['a broken incubator', (s: any) => (s.incubator = { eggs: { breed: 'conure' } })],
  ['a species raised twice', (s: any) => (s.raised = ['budgie', 'budgie'])],
  ['a fox at a cage that is not there', (s: any) => (s.fox.visit = { cageId: 'cage-8', left: 0.5, hits: 0, guarded: 0, out: 0 })],
])('a bigger game with %s is refused', (_, change) => {
  const s = big()
  change(s)
  expect(readSaveFile(writeSaveFile(s, 1))).toBeNull()
})

test('a family of three dogs comes back the same', () => {
  const s = newGame('girl')
  family(s)
  s.pup = 0
  expect(readSaveFile(writeSaveFile(s, 1))).toEqual(s)
})
