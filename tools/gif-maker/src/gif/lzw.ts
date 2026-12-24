import type { Writer } from "./bytes.ts"

/** Codes have at most 12 bits. */
const longest = 12
const most = 1 << longest

/**
 * For each code and each index that can follow it, the code of both together. An entry also has the
 * number of the round it is from, so that starting over doesn't take clearing a million of them.
 */
let table: Int32Array | undefined
let round = 0

/**
 * Compresses a list of indices the way GIF does: whatever came before gets a number, and is then written
 * as that number. `bits` is what an index takes, and at least 2.
 */
export const compress = (indices: Uint8Array, bits: number, out: Writer): void => {
  table ??= new Int32Array(most * 256)
  const codes = table
  const clear = 1 << bits
  const end = clear + 1
  let next = end + 1
  let width = bits + 1

  // Codes are packed without gaps, into blocks of at most 255 bytes that each begin with their length.
  const block = new Uint8Array(255)
  let filled = 0
  let held = 0
  let count = 0
  const flush = () => {
    if (filled === 0) return
    out.byte(filled)
    out.all(block.subarray(0, filled))
    filled = 0
  }
  const put = () => {
    block[filled] = held & 255
    filled += 1
    if (filled === 255) flush()
  }
  const write = (code: number) => {
    held |= code << count
    count += width
    while (count >= 8) {
      put()
      held >>>= 8
      count -= 8
    }
  }
  const restart = () => {
    // An entry has room for 19 bits of its round.
    if (round === 0x7ffff) {
      codes.fill(0)
      round = 0
    }
    round += 1
  }

  out.byte(bits)
  restart()
  write(clear)
  let code = indices[0] ?? 0
  for (let at = 1; at < indices.length; at += 1) {
    const index = indices[at]!
    const place = (code << 8) | index
    const known = codes[place]!
    if (known >>> longest === round) {
      code = known & (most - 1)
      continue
    }
    write(code)
    code = index
    if (next === most) {
      write(clear)
      restart()
      next = end + 1
      width = bits + 1
      continue
    }
    codes[place] = (round << longest) | next
    // The reader learns each code one step later, so it still reads the one before with fewer bits.
    if (next === 1 << width) width += 1
    next += 1
  }
  write(code)
  if (next === 1 << width && width < longest) width += 1
  write(end)
  if (count > 0) put()
  flush()
  out.byte(0)
}
