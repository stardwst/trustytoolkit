import { blocksOf, versions, type Level } from "./capacity.ts"
import { protect } from "./correction.ts"
import { draw, type Matrix } from "./matrix.ts"
import { bitsOf, count, ranges, segment, type Bits, type Range } from "./segments.ts"

export type Code = Matrix & { version: number; level: Level }

/** What a text takes at most in a code, counted in letters of one byte. */
export type Room = { used: number; limit: number }

/** The mode and the length before the text in the largest codes, for a text in one piece. */
const header = 20
const largest = 40

/** The most letters that fit at a level, if they take one byte each, as English ones do. */
export const limitOf = (level: Level): number =>
  Math.floor((blocksOf(largest, level).data * 8 - header) / 8)

/** The digits that the largest code holds. There is no more room for anything else. */
const most = 7089

/** Close to what a text would take, without the work of finding its shortest form. */
const estimate = (text: string): number => {
  if (/^\d*$/.test(text)) return Math.ceil((text.length * 10) / 3 / 8)
  if (/^[\dA-Z $%*+./:-]*$/.test(text)) return Math.ceil((text.length * 5.5) / 8)
  return new TextEncoder().encode(text).length
}

/** Writes bits one after another, and fills up the rest the way the standard says. */
const pack = (bits: readonly Bits[], length: number): Uint8Array => {
  const bytes = new Uint8Array(length)
  let position = 0
  for (const [value, size] of bits) {
    for (let bit = size - 1; bit >= 0; bit -= 1) {
      if ((value >>> bit) & 1) bytes[position >>> 3]! |= 0x80 >>> (position & 7)
      position += 1
    }
  }
  // Four zeros end the text, or as many as there is room for. They are there already.
  const end = Math.ceil(Math.min(position + 4, length * 8) / 8)
  for (let index = end; index < length; index += 1) bytes[index] = (index - end) % 2 ? 0x11 : 0xec
  return bytes
}

/** The smallest code that holds exactly this text, or how far it is from fitting. */
export const encode = (text: string, level: Level): { code: Code } | { tooLong: Room } => {
  // A pasted book would keep the page busy for seconds.
  if (text.length > most) return { tooLong: { used: estimate(text), limit: limitOf(level) } }
  let used = 0
  for (const [index, { from, to }] of ranges.entries()) {
    const range = index as Range
    const bits = bitsOf(segment(text, range), range)
    const length = count(bits)
    const version = versions
      .slice(from - 1, to)
      .find((candidate) => length <= blocksOf(candidate, level).data * 8)
    if (version !== undefined) {
      const blocks = blocksOf(version, level)
      const matrix = draw(version, level, protect(pack(bits, blocks.data), blocks))
      return { code: { ...matrix, version, level } }
    }
    used = Math.ceil((length - header) / 8)
  }
  return { tooLong: { used, limit: limitOf(level) } }
}
