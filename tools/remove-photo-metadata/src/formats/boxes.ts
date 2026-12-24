import { four, join, latin, text, viewOf } from "../bytes.ts"
import { Refusal } from "../split.ts"

/** A HEIC is made of boxes, which can hold boxes themselves. */
export type Box = { type: string; data: Uint8Array; whole: Uint8Array; start: number }

/** Real files have a few hundred at most. */
const mostBoxes = 10_000

/** `loose` stops at what isn't a box, as phones put things of their own behind a file's last one. */
export const boxesIn = (bytes: Uint8Array, loose = false): Box[] => {
  const view = viewOf(bytes)
  const boxes: Box[] = []
  let start = 0
  while (start + 8 <= bytes.length) {
    const short = view.getUint32(start)
    const head = short === 1 ? 16 : 8
    if (start + head > bytes.length) break
    // Zero stands for the rest of the file, and one for a longer number after the name.
    const size =
      short === 0
        ? bytes.length - start
        : short === 1
          ? Number(view.getBigUint64(start + 8))
          : short
    const end = start + size
    if (size < head || end > bytes.length) {
      if (loose) return boxes
      throw new RangeError("The HEIC is cut short.")
    }
    if (boxes.length === mostBoxes) throw new Refusal("damaged")
    boxes.push({
      type: text(bytes.subarray(start + 4, start + 8)),
      data: bytes.subarray(start + head, end),
      whole: bytes.subarray(start, end),
      start: start + head,
    })
    start = end
  }
  return boxes
}

export const box = (type: string, ...parts: readonly Uint8Array[]): Uint8Array => {
  const data = join(...parts)
  return join(four(data.length + 8), latin(type), data)
}

/** A box that starts with a version and three bytes of flags. */
export const versioned = (
  type: string,
  version: number,
  flags: number,
  ...parts: readonly Uint8Array[]
): Uint8Array => box(type, four(version * 2 ** 24 + flags), ...parts)

/** Reads one number after another. */
export const reader = (data: Uint8Array) => {
  const view = viewOf(data)
  let at = 0
  const number = (size: number): number => {
    const start = at
    at += size
    if (size === 0) return 0
    if (size === 1) return view.getUint8(start)
    if (size === 2) return view.getUint16(start)
    if (size === 4) return view.getUint32(start)
    if (size === 8) return Number(view.getBigUint64(start))
    throw new RangeError("The HEIC has a number of an unknown size.")
  }
  return {
    number,
    /** Letters up to a zero, or to the end. */
    word: (): string => {
      const end = data.indexOf(0, at)
      const word = text(data.subarray(at, end === -1 ? data.length : end))
      at = end === -1 ? data.length : end + 1
      return word
    },
    letters: (count: number): string => {
      at += count
      return text(data.subarray(at - count, at))
    },
    bytes: (count: number): Uint8Array => {
      at += count
      if (at > data.length) throw new RangeError("The HEIC is cut short.")
      return data.subarray(at - count, at)
    },
    isDone: () => at >= data.length,
  }
}
