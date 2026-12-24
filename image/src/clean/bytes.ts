import { measure } from "./measure.ts"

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
export const unpack = async (
  packed: Uint8Array,
  use: (piece: Uint8Array) => boolean,
  type: CompressionFormat = "deflate",
): Promise<boolean> => {
  const stream = new Blob([new Uint8Array(packed)])
    .stream()
    .pipeThrough(new DecompressionStream(type))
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

/**
 * What was packed, if all of it is there. Something else can follow. `right` tells whether the sum at
 * its end is there and fits, which some browsers don't mind.
 */
export const inflateStart = async (
  packed: Uint8Array,
  most: number,
): Promise<{ data: Bytes; right: boolean } | undefined> => {
  const all = await inflate(packed, most)
  if (all.whole) return { data: all.data, right: true }
  if (!isDeflate(packed)) return undefined
  const found = measure(packed.subarray(2), most)
  if (found === undefined) return undefined
  const pieces: Uint8Array[] = []
  const isWhole = await unpack(
    packed.subarray(2, 2 + found.end),
    (piece) => {
      pieces.push(piece)
      return true
    },
    "deflate-raw",
  )
  if (!isWhole) return undefined
  const data = join(...pieces)
  const sum = packed.subarray(2 + found.end, 2 + found.end + 4)
  return { data, right: isSame(sum, four(sumOf(data, 1))) }
}

/** Whether something is packed in the way that the first two bytes have to say. */
const isDeflate = ([method = 0, marks = 0]: Uint8Array): boolean =>
  (method & 15) === 8 && method <= 0x7f && (marks & 32) === 0 && (method * 256 + marks) % 31 === 0

/** Whether something unpacks to this many bytes, and there is nothing else in it. */
export const unpacksTo = async (packed: Uint8Array, wanted: number): Promise<boolean> => {
  let size = 0
  const whole = await unpack(packed, (piece) => {
    size += piece.length
    return size <= wanted
  })
  return whole && size === wanted
}

/** The sum that ends packed data, over what was packed. Goes on from the one of what came before. */
const sumOf = (bytes: Uint8Array, before: number): number => {
  let [low, high] = [before & 0xffff, before >>> 16]
  // So many bytes can be added before a number gets too big.
  for (let start = 0; start < bytes.length; start += 4096) {
    for (const byte of bytes.subarray(start, start + 4096)) {
      low += byte
      high += low
    }
    low %= 65_521
    high %= 65_521
  }
  return high * 65_536 + low
}

/** How much a program can leave behind the pixels of a small picture. More looks made on purpose. */
const mostLeft = 1_000_000

/**
 * Packed pixels that hold so many bytes and nothing else. A few programs leave something behind them,
 * or no sum at their end, and browsers show the picture anyway. Then what is wrong gets taken out.
 * `undefined` if there are fewer bytes than that, or if the sum is wrong: Firefox leaves out the last
 * pixels then, and the others don't.
 */
export const packedOnly = async (
  packed: Uint8Array,
  wanted: number,
): Promise<Uint8Array | undefined> => {
  if (await unpacksTo(packed, wanted)) return packed
  if (!isDeflate(packed)) return undefined
  const { size, end } = measure(packed.subarray(2), wanted * 2 + mostLeft) ?? { size: 0, end: 0 }
  if (size < wanted) return undefined
  const inside = packed.subarray(2, 2 + end)
  let count = 0
  let sum = 1
  const pieces: Uint8Array[] = []
  const isWhole = await unpack(
    inside,
    (piece) => {
      if (size > wanted) pieces.push(piece.subarray(0, Math.max(0, wanted - count)))
      count += piece.length
      sum = sumOf(piece, sum)
      return true
    },
    "deflate-raw",
  )
  const behind = packed.subarray(2 + end, 2 + end + 4)
  if (!isWhole || (behind.length > 0 && !isSame(behind, four(sum)))) return undefined
  return size > wanted ? deflate(join(...pieces)) : join(packed.subarray(0, 2), inside, four(sum))
}
