// The game's own file for the animals. It was made for a model that may not be handed on, which is no longer in the game.
const MARK = 'BCP1'
const HEAD = 12

/** Mixes the bytes up. Doing it twice brings them back. */
function scramble(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length)
  let k = 0x2f6e2b1
  for (let i = 0; i < b.length; i++) {
    k ^= k << 13
    k ^= k >>> 17
    k ^= k << 5
    out[i] = b[i] ^ (k & 255)
  }
  return out
}
const sum = (b: Uint8Array) => b.reduce((n, x) => (Math.imul(n, 31) + x) >>> 0, 7)

/** Used by tools/prepare-animals.mjs. */
export function pack(model: Uint8Array): Uint8Array {
  const out = new Uint8Array(HEAD + model.length)
  out.set(new TextEncoder().encode(MARK))
  const head = new DataView(out.buffer)
  head.setUint32(4, model.length)
  head.setUint32(8, sum(model))
  out.set(scramble(model), HEAD)
  return out
}
export function unpack(file: ArrayBuffer): ArrayBuffer {
  const b = new Uint8Array(file)
  const head = new DataView(file)
  if (b.length <= HEAD || new TextDecoder().decode(b.subarray(0, 4)) !== MARK || head.getUint32(4) !== b.length - HEAD) throw new Error('Not a packed model.')
  const model = scramble(b.subarray(HEAD))
  if (head.getUint32(8) !== sum(model)) throw new Error('Not a packed model.')
  return model.buffer as ArrayBuffer
}
