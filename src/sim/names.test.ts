import { expect, test } from 'vitest'
import { newName } from './breeds'
import { cleanName, renameBird } from './names'
import { newGame } from './newGame'

test.each([
  ['  Kiwi  ', 'Kiwi'],
  ['Sir   Tweet', 'Sir Tweet'],
  ['', ''],
  ['   \n\t ', ''],
  ['\u200b\u0000', ''],
  ['Abcdefghijklmnop', 'Abcdefghijkl'],
  ['Abcdefghijk lmn', 'Abcdefghijk'],
  ['🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦', '🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦🐦'],
  ['<b>x</b>', '<b>x</b>'],
])('%j becomes %j', (text, name) => expect(cleanName(text)).toBe(name))
test('a bird can be renamed, but not to nothing or to a name in use', () => {
  const s = newGame('girl')
  expect(renameBird(s, 'bird-1', ' Rio ')).toEqual({ ok: true, message: 'Pip is now called Rio.' })
  expect(s.cages[0].birds[0].name).toBe('Rio')
  const before = structuredClone(s)
  expect(renameBird(s, 'bird-1', '  ').ok).toBe(false)
  expect(renameBird(s, 'bird-1', 'mango').message).toBe('You already have a bird called Mango.')
  expect(renameBird(s, 'bird-99', 'Zed').ok).toBe(false)
  expect(s).toEqual(before)
  expect(renameBird(s, 'bird-1', 'rio').ok).toBe(true)
})
test.each([
  ['\u2800\u3164\ufe0f', ''],
  ['a \u200b b', 'a b'],
  ['👨‍👩‍👧 Kiwi', '👨‍👩‍👧 Kiwi'],
  ['a\u200db', 'ab'],
])('%j becomes %j', (text, name) => expect(cleanName(text)).toBe(name))
test('a chick is not given a name in use, whatever its capitals', () => {
  const s = newGame('girl')
  renameBird(s, 'bird-1', 'kiwi')
  for (let i = 0; i < 300; i++) expect(newName(s).toLowerCase()).not.toBe('kiwi')
})
