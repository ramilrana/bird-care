import { expect, test } from 'vitest'
import { pack, unpack } from './packed'

const model = new Uint8Array(5000).map((_, i) => (i * 7) % 256)
model.set(new TextEncoder().encode('glTF'))
const buffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer

test('a packed model comes back the same', () => {
  expect(new Uint8Array(unpack(buffer(pack(model))))).toEqual(model)
})
test('a packed file is not a model anyone else can open', () => {
  const text = new TextDecoder('latin1').decode(pack(model))
  expect(text).not.toContain('glTF')
  expect(text.startsWith('BCP1')).toBe(true)
})
test.each([
  ['a plain model', model],
  ['an empty file', new Uint8Array()],
  ['a cut-off file', pack(model).slice(0, 3000)],
  ['a web page', new TextEncoder().encode('<!doctype html><html></html>')],
])('%s is refused', (_, file) => expect(() => unpack(buffer(file))).toThrow('Not a packed model.'))
