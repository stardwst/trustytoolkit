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

/** Packs as a PNG does. */
export const deflate = async (bytes: Uint8Array): Promise<Bytes> => {
  const packed = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(packed).arrayBuffer())
}

/**
 * Unpacks what a PNG has packed, a piece at a time, until `use` has seen enough and says `false`. A
 * small file can unpack to more than any device can hold. Returns whether it came to its end, with
 * nothing behind it.
 */
const unpack = async (
  packed: Uint8Array,
  use: (piece: Uint8Array) => boolean,
): Promise<boolean> => {
  const stream = new Blob([new Uint8Array(packed)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
  const pieces = stream.getReader()
  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop
      const { done, value } = await pieces.read()
      if (done) return true
      if (!use(value)) {
        // oxlint-disable-next-line no-await-in-loop
        await pieces.cancel()
        return false
      }
    }
  } catch {
    // It is damaged, cut short, or followed by something else.
    return false
  }
}

/** What was packed, or as much of it as can be had. `whole` tells whether that is all of it. */
export const inflate = async (
  packed: Uint8Array,
  most: number,
): Promise<{ data: Bytes; whole: boolean }> => {
  const pieces: Uint8Array[] = []
  let size = 0
  const whole = await unpack(packed, (piece) => {
    pieces.push(piece)
    size += piece.length
    return size <= most
  })
  return { data: join(...pieces), whole }
}

/** Whether something unpacks to this many bytes, and there is nothing else in it. */
export const unpacksTo = async (packed: Uint8Array, wanted: number): Promise<boolean> => {
  let size = 0
  const whole = await unpack(packed, (piece) => {
    size += piece.length
    return size <= wanted
  })
  return whole && size === wanted
}
