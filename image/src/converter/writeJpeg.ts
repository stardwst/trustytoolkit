import { plain } from "../clean/profile.ts"
import { dress } from "./jpeg.ts"
import { flatten, type Picture, type Taker } from "./picture.ts"
import { Refusal, type Loss, type Output } from "./protocol.ts"

type Bytes = Uint8Array<ArrayBuffer>
type Size = Pick<Picture, "width" | "height">

/** Hard to tell from the original, at about half the size of the highest setting. */
const quality = 92

/** A JPG could hold 35 more, but the library that opens most of them stops here. */
const longestSide = 65_500

const diagonal = (at: number): number => (at >> 3) + (at & 7)

/** The order in which the 64 numbers of a block are stored: along its diagonals, back and forth. */
const zigzag = Uint8Array.from(
  Array.from({ length: 64 }, (_, at) => at).toSorted(
    (one, other) =>
      diagonal(one) - diagonal(other) || (diagonal(one) % 2 === 1 ? one - other : other - one),
  ),
)

/** How coarsely each number is stored at a quality of 50, from annex K of the JPEG standard. */
const lightSteps = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113,
  92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
]
const colorCorner = [
  [17, 18, 24, 47],
  [18, 21, 26, 66],
  [24, 26, 56],
  [47, 66],
]
const colorSteps = Array.from({ length: 64 }, (_, at) => colorCorner[at >> 3]?.[at & 7] ?? 99)

/** The same for the quality that is written, scaled as the library that most programs use does. */
const finer = (steps: number[]): Uint8Array =>
  Uint8Array.from(steps, (step) => Math.max(1, Math.floor((step * (200 - quality * 2) + 50) / 100)))

/** What `transform` leaves each row and column multiplied by. */
const scales = [
  1, 1.387_039_845, 1.306_562_965, 1.175_875_602, 1, 0.785_694_958, 0.541_196_1, 0.275_899_379,
]

/**
 * From 64 pixels to how much there is of each of 64 patterns, by Arai, Agui and Nakajima. This does
 * eight lines, whose numbers are `next` apart, and which start `line` apart.
 */
const transform = (block: Float32Array, next: number, line: number): void => {
  for (let start = 0; start < 8 * line; start += line) {
    const v0 = block[start]!
    const v1 = block[start + next]!
    const v2 = block[start + 2 * next]!
    const v3 = block[start + 3 * next]!
    const v4 = block[start + 4 * next]!
    const v5 = block[start + 5 * next]!
    const v6 = block[start + 6 * next]!
    const v7 = block[start + 7 * next]!

    const outer = v0 + v7 + v3 + v4
    const inner = v1 + v6 + v2 + v5
    const across = v0 + v7 - v3 - v4
    const turned = (v1 + v6 - v2 - v5 + across) * Math.SQRT1_2
    block[start] = outer + inner
    block[start + 4 * next] = outer - inner
    block[start + 2 * next] = across + turned
    block[start + 6 * next] = across - turned

    const low = v3 - v4 + v2 - v5
    const middle = (v2 - v5 + v1 - v6) * Math.SQRT1_2
    const high = v1 - v6 + v0 - v7
    const shared = (low - high) * 0.382_683_433
    const near = 0.541_196_1 * low + shared
    const far = 1.306_562_965 * high + shared
    const sum = v0 - v7 + middle
    const difference = v0 - v7 - middle
    block[start + 5 * next] = difference + near
    block[start + 3 * next] = difference - near
    block[start + next] = sum + far
    block[start + 7 * next] = sum - far
  }
}

/** A code that no file uses: one of only ones, which the standard rules out. */
const reserved = 256
const longestCode = 16

/** How many codes of each length are best for symbols that come up this often. */
const lengthsFor = (counts: Uint32Array): number[] => {
  let groups = Array.from(counts, (count, symbol) => ({ count, symbols: [symbol] })).filter(
    ({ count }) => count > 0,
  )
  groups.push({ count: 1, symbols: [reserved] })
  const depth = new Map(groups.map(({ symbols: [symbol = 0] }) => [symbol, 0]))
  while (groups.length > 1) {
    // The two that come up least share the start of their codes, which makes all of them longer.
    groups = groups.toSorted((one, other) => other.count - one.count)
    const pair = groups.splice(-2)
    const symbols = pair.flatMap((group) => group.symbols)
    for (const symbol of symbols) depth.set(symbol, (depth.get(symbol) ?? 0) + 1)
    groups.push({ count: pair.reduce((sum, { count }) => sum + count, 0), symbols })
  }

  const lengths = Array<number>(Math.max(longestCode, ...depth.values()) + 1).fill(0)
  for (const length of depth.values()) lengths[length]! += 1
  // Too long ones become shorter in pairs, for which a shorter one makes room by growing.
  for (let length = lengths.length - 1; length > longestCode; length -= 1) {
    while (lengths[length]! > 0) {
      let from = length - 2
      while (lengths[from] === 0) from -= 1
      lengths[length]! -= 2
      lengths[length - 1]! += 1
      lengths[from + 1]! += 2
      lengths[from]! -= 1
    }
  }
  // The reserved code is the last of the longest.
  const last = lengths.findLastIndex((count) => count > 0)
  lengths[last]! -= 1
  return lengths.slice(1, longestCode + 1)
}

/** The best code for each symbol: how it is written into the file, and `code << 5 | length`. */
export const codesFor = (counts: Uint32Array): { stated: number[]; codes: Uint32Array } => {
  const lengths = lengthsFor(counts)
  const symbols = Array.from(counts, (count, symbol) => ({ count, symbol }))
    .filter(({ count }) => count > 0)
    .toSorted((one, other) => other.count - one.count)
    .map(({ symbol }) => symbol)
  const codes = new Uint32Array(256)
  let code = 0
  let at = 0
  for (const [index, count] of lengths.entries()) {
    for (const symbol of symbols.slice(at, at + count)) {
      codes[symbol] = (code << 5) | (index + 1)
      code += 1
    }
    at += count
    code <<= 1
  }
  return { stated: [...lengths, ...symbols], codes }
}

const room = 1 << 20

/** Bytes in pieces, as nobody knows how many there will be. */
const createPieces = () => {
  const full: Bytes[] = []
  let piece = new Uint8Array(room)
  return {
    /** The piece to write into, which has at least `needed` bytes left after the `used` ones. */
    next: (used: number, needed: number): Bytes => {
      if (used + needed <= room) return piece
      full.push(piece.subarray(0, used))
      piece = new Uint8Array(room)
      return piece
    },
    all: (used: number): Bytes[] => [...full, piece.subarray(0, used)],
  }
}

/** More than a block ever takes, with every byte of it followed by a zero. */
const blockRoom = 512

const segment = (marker: number, content: number[]): number[] => {
  const length = content.length + 2
  return [0xff, marker, length >> 8, length & 0xff, ...content]
}

const joined = (parts: Bytes[]): Bytes => {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.length
  }
  return whole
}

/** One of brightness, blue and red. */
const createPlane = (steps: Uint8Array, first: Uint32Array, rest: Uint32Array) => ({
  block: new Float32Array(64),
  shares: Float32Array.from(
    steps,
    (step, at) => 1 / (step * scales[at >> 3]! * scales[at & 7]! * 8),
  ),
  /** How often each symbol came up: of the first number in a block, and of all others. */
  first,
  rest,
  last: 0,
})

type Plane = ReturnType<typeof createPlane>

const endOfBlock = 0x00

/**
 * Writes a JPG in which each pixel has its own color, where a browser's canvas may share one between
 * four. It takes rows from the top, any number at a time, and keeps only what goes into the file.
 *
 * What the blocks come to is noted first, one byte for each symbol and up to two for its number. Only
 * the end tells which symbols are common, and should have the short codes.
 */
export const createWriter = ({ width, height }: Size): Taker & { finish: () => Bytes } => {
  const steps = [finer(lightSteps), finer(colorSteps)] as const
  const counts = Array.from({ length: 4 }, () => new Uint32Array(256))
  const [lightFirst, lightRest, colorFirst, colorRest] = counts as [
    Uint32Array,
    Uint32Array,
    Uint32Array,
    Uint32Array,
  ]
  const light = createPlane(steps[0], lightFirst, lightRest)
  const blue = createPlane(steps[1], colorFirst, colorRest)
  const red = createPlane(steps[1], colorFirst, colorRest)

  const pieces = createPieces()
  let notes = pieces.next(0, 0)
  let used = 0

  /** The lower half of a symbol says how many bits the number has. Below zero, it is one less. */
  const note = (symbols: Uint32Array, zeros: number, level: number) => {
    const bits = 32 - Math.clz32(Math.abs(level))
    const symbol = (zeros << 4) | bits
    symbols[symbol]! += 1
    notes[used] = symbol
    used += 1
    if (bits === 0) return
    const stored = level < 0 ? level + (1 << bits) - 1 : level
    if (bits > 8) {
      notes[used] = stored >> 8
      used += 1
    }
    notes[used] = stored
    used += 1
  }

  const levels = new Int32Array(64)
  const noteBlock = (plane: Plane) => {
    const { block, shares, first, rest } = plane
    transform(block, 1, 8)
    transform(block, 8, 1)
    let end = 0
    for (let at = 0; at < 64; at += 1) {
      const from = zigzag[at]!
      const level = Math.round(block[from]! * shares[from]!)
      levels[at] = level
      if (level !== 0) end = at
    }
    notes = pieces.next(used, blockRoom)
    if (used + blockRoom > room) used = 0
    note(first, 0, levels[0]! - plane.last)
    plane.last = levels[0]!
    let zeros = 0
    for (let at = 1; at <= end; at += 1) {
      const level = levels[at]!
      if (level === 0) {
        zeros += 1
        continue
      }
      for (; zeros > 15; zeros -= 16) note(rest, 15, 0)
      note(rest, zeros, level)
      zeros = 0
    }
    if (end < 63) note(rest, 0, 0)
  }

  /** Eight rows. The last ones of a picture are repeated where there are fewer. */
  const band = new Uint8ClampedArray(width * 8 * 4)
  let held = 0
  const noteBand = () => {
    for (let left = 0; left < width; left += 8) {
      for (let to = 0; to < 64; to += 1) {
        const x = Math.min(left + (to & 7), width - 1)
        const at = (Math.min(to >> 3, held - 1) * width + x) * 4
        const r = band[at]!
        const g = band[at + 1]!
        const b = band[at + 2]!
        // Whole numbers, as what opens the file makes such of them again. Areas of one color would come
        // out one step off more often. Half a blue or red goes down, as libjpeg has it.
        light.block[to] = Math.round(0.299 * r + 0.587 * g + 0.114 * b) - 128
        blue.block[to] = Math.ceil(0.5 * b - 0.168_735_892 * r - 0.331_264_108 * g - 0.5)
        red.block[to] = Math.ceil(0.5 * r - 0.418_687_589 * g - 0.081_312_411 * b - 0.5)
      }
      noteBlock(light)
      noteBlock(blue)
      noteBlock(red)
    }
    held = 0
  }

  const add = (rows: Uint8ClampedArray) => {
    const line = width * 4
    for (let at = 0; at < rows.length;) {
      const taken = Math.min(rows.length - at, (8 - held) * line)
      band.set(rows.subarray(at, at + taken), held * line)
      held += taken / line
      at += taken
      if (held === 8) noteBand()
    }
  }

  const finish = (): Bytes => {
    if (held > 0) noteBand()
    const tables = counts.map(codesFor)
    const intro = [
      0xff,
      0xd8,
      ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
      ...steps.flatMap((table, id) =>
        segment(0xdb, [id, ...Array.from(zigzag, (at) => table[at]!)]),
      ),
      ...segment(0xc0, [
        8,
        height >> 8,
        height & 0xff,
        width >> 8,
        width & 0xff,
        3,
        // For each plane its name, that each pixel has one, and its steps.
        1,
        0x11,
        0,
        2,
        0x11,
        1,
        3,
        0x11,
        1,
      ]),
      ...tables.flatMap(({ stated }, at) =>
        segment(0xc4, [((at & 1) << 4) | (at >> 1), ...stated]),
      ),
      ...segment(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]),
    ]
    return joined([Uint8Array.from(intro), ...packed(pieces.all(used), tables)])
  }
  return { add, finish }
}

/** Gives each symbol in the notes its code, block after block. */
const packed = (notes: Bytes[], tables: { codes: Uint32Array }[]): Bytes[] => {
  const pieces = createPieces()
  let out = pieces.next(0, 0)
  let used = 0
  let bits = 0
  let held = 0
  const put = (value: number, length: number) => {
    bits = (bits << length) | value
    held += length
    while (held >= 8) {
      held -= 8
      const byte = (bits >> held) & 0xff
      out[used] = byte
      used += 1
      if (byte !== 0xff) continue
      // This byte starts a marker, unless a zero follows it.
      out[used] = 0
      used += 1
    }
    bits &= (1 << held) - 1
  }

  let plane = 0
  for (const piece of notes) {
    for (let at = 0; at < piece.length;) {
      out = pieces.next(used, blockRoom)
      if (used + blockRoom > room) used = 0
      const table = plane === 0 ? 0 : 2
      for (let filled = 0; filled < 64;) {
        const symbol = piece[at]!
        at += 1
        const code = tables[filled === 0 ? table : table + 1]!.codes[symbol]!
        put(code >> 5, code & 31)
        const length = symbol & 15
        if (length > 8) {
          put(piece[at]!, length - 8)
          at += 1
        }
        if (length > 0) {
          put(piece[at]!, Math.min(length, 8))
          at += 1
        }
        if (filled > 0 && symbol === endOfBlock) break
        filled += (symbol >> 4) + 1
      }
      plane = (plane + 1) % 3
    }
  }
  // Ones fill up the last byte, and the end has a marker.
  if (held > 0) put((1 << (8 - held)) - 1, 8 - held)
  return [...pieces.all(used), Uint8Array.of(0xff, 0xd9)]
}

/** Makes a JPG of a picture that comes a few rows at a time. Refuses a size that no JPG can have. */
export const createJpeg = (size: Size) => {
  if (Math.max(size.width, size.height) > longestSide) throw new Refusal("size")
  const writer = createWriter(size)
  let transparent = false
  return {
    add: (rows: Uint8ClampedArray<ArrayBuffer>, top: number) => {
      transparent = flatten(rows) || transparent
      writer.add(rows, top)
    },
    finish: ({ profile: own }: Pick<Picture, "profile">): { output: Output; losses: Loss[] } => {
      // The one of a screen can say whose it is.
      const profile = own && plain(own)?.profile
      const losses: Loss[] = transparent ? ["transparency"] : []
      if (own && !profile) losses.push("colors")
      return { output: { blob: dress(writer.finish(), { profile }) }, losses }
    },
  }
}
