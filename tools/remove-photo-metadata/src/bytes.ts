export type Bytes = Uint8Array<ArrayBuffer>

export const latin = (value: string): Bytes => Uint8Array.from(value, (char) => char.charCodeAt(0))

const decoder = new TextDecoder("latin1")

/** Bytes as text, one letter each. */
export const text = (bytes: Uint8Array): string => decoder.decode(bytes)

export const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

export const join = (...parts: readonly Uint8Array[]): Bytes => {
  const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let offset = 0
  for (const part of parts) {
    whole.set(part, offset)
    offset += part.length
  }
  return whole
}

/** A number as two or four bytes, the high one first. */
export const two = (value: number): Bytes => Uint8Array.of(value >> 8, value & 255)
export const four = (value: number): Bytes =>
  Uint8Array.of(value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255)

export const isSame = (one: Uint8Array, other: Uint8Array): boolean =>
  one.length === other.length && one.every((byte, index) => byte === other[index])

/** Where a run of letters starts, or -1. */
export const find = (bytes: Uint8Array, mark: string, from = 0): number => {
  const letters = latin(mark)
  const first = letters[0] ?? 0
  let index = bytes.indexOf(first, from)
  while (index !== -1) {
    const at = index
    if (letters.every((letter, offset) => bytes[at + offset] === letter)) return index
    index = bytes.indexOf(first, index + 1)
  }
  return -1
}

const pipe = async (
  bytes: Uint8Array,
  through: CompressionStream | DecompressionStream,
): Promise<Bytes> => {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(through)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Packs and unpacks as a PNG does. Unpacking throws if the data is damaged or cut off. */
export const deflate = (bytes: Uint8Array): Promise<Bytes> =>
  pipe(bytes, new CompressionStream("deflate"))
export const inflate = (bytes: Uint8Array): Promise<Bytes> =>
  pipe(bytes, new DecompressionStream("deflate"))
