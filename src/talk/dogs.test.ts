import { expect, test } from 'vitest'
import { createDogTalk, type DogNear } from './dogs'
import { DOG_LINES, type DogOccasion } from './lines'
import { say } from './talk'

const from = (text: string, name = 'Ana') => (Object.keys(DOG_LINES) as DogOccasion[]).filter((o) => DOG_LINES[o].some((l) => say(l, name) === text))
const buddy: DogNear = { id: 'dog-3', distance: 2, pup: false, hungry: false }
const coco: DogNear = { id: 'dog-5', distance: 2, pup: true, hungry: false }
const setUp = (...dogs: DogNear[]) => {
  let n = 0
  const talk = createDogTalk(() => (n = (n + 0.37) % 1))
  const listen = (seconds: number, more: Partial<Parameters<typeof talk.update>[1]> = {}) => {
    const said: { at: number; dogId: string; text: string }[] = []
    for (let t = 0; t < seconds; t += 0.1) {
      const line = talk.update(0.1, { dogs, name: 'Ana', quiet: false, taken: false, love: false, ...more })
      if (line) said.push({ at: t, ...line })
    }
    return said
  }
  return { talk, listen }
}

test('a dog says hello by name, once, and then only now and then', () => {
  const { listen } = setUp(buddy)
  const [first, ...more] = listen(30)
  expect(first.at).toBeLessThan(0.2)
  expect(from(first.text)).toContain('hello')
  expect(more).toEqual([])
  const later = listen(300)
  expect(later.length).toBeGreaterThan(2)
  expect(later.length).toBeLessThan(9)
  for (const x of later) expect(from(x.text)).toContain('chatter')
})
test('after a good while away it is glad, and far away it says nothing', () => {
  const { talk, listen } = setUp(buddy)
  listen(5)
  talk.cameBack()
  expect(from(listen(1)[0].text)).toContain('back')
  expect(setUp({ ...buddy, distance: 3.2 }).listen(100)).toEqual([])
})
test('a hungry one asks for a bone, whatever else there is to say', () => {
  const said = setUp({ ...buddy, hungry: true }).listen(200)
  expect(said.length).toBeGreaterThan(2)
  for (const x of said) expect(from(x.text)).toContain('hungry')
})
test('thanks come at once, from one that is near', () => {
  const { talk, listen } = setUp({ ...buddy, distance: 9 }, { ...coco, id: 'dog-4', pup: false })
  listen(5)
  talk.thanked()
  const [said] = listen(1)
  expect(from(said.text)).toContain('thanks')
  expect(said.dogId).toBe('dog-4')
})
test('a pup has words of its own', () => {
  const said = setUp(coco).listen(400)
  expect(said.length).toBeGreaterThan(3)
  for (const x of said) expect(from(x.text).some((o) => o.startsWith('pup'))).toBe(true)
})
test('parents who are happy together say so', () => {
  const said = setUp(buddy).listen(600, { love: true })
  expect(said.some((x) => from(x.text).includes('love'))).toBe(true)
})
test('while a bird speaks, or the fox is out, dogs wait', () => {
  const { talk, listen } = setUp(buddy)
  expect(listen(50, { taken: true })).toEqual([])
  expect(listen(50, { quiet: true })).toEqual([])
  talk.petted('dog-3')
  expect(listen(5, { taken: true })).toEqual([])
})
test('a petted dog says something itself, now and then', () => {
  const { talk, listen } = setUp(buddy, coco)
  listen(6)
  let mine = 0
  for (let i = 0; i < 60; i++) {
    talk.petted('dog-5')
    const said = listen(0.2).filter((x) => x.dogId === 'dog-5' && from(x.text).includes('pupPet'))
    mine += said.length
    listen(4)
  }
  expect(mine).toBeGreaterThan(8)
  expect(mine).toBeLessThan(35)
})
test('there are enough lines, short, and none blames the child', () => {
  for (const o of Object.keys(DOG_LINES) as DogOccasion[]) {
    expect(new Set(DOG_LINES[o]).size, o).toBeGreaterThanOrEqual(6)
    for (const l of DOG_LINES[o]) {
      expect(say(l, 'Maximilianus').length, l).toBeLessThanOrEqual(40)
      expect(say(l, '')).not.toMatch(/\{name\}|, [!?.]/)
      expect(l).not.toMatch(/forgot|late|bad|why did|never came/i)
    }
  }
})
