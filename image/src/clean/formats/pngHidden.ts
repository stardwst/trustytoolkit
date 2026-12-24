import { Refusal } from "../split.ts"
import { readRows, rewriteRows, type Layout } from "./pngRows.ts"

/** One of the pictures in a PNG: its packed pixels, and how they are saved. */
export type Pixels = { data: Uint8Array; layout: Layout }

type Change = (row: Uint8Array, across: number) => void

const refuse = (): never => {
  throw new Refusal("damaged")
}

/** Looks at each row of all pictures, until `use` has seen enough. */
const readAll = async (
  pictures: readonly Pixels[],
  use: (row: Uint8Array, across: number) => boolean,
): Promise<void> => {
  let isWanted = true
  for (const { data, layout } of pictures) {
    // oxlint-disable-next-line no-await-in-loop
    const isRight = await readRows(data, layout, (row, across) => {
      isWanted &&= use(row, across)
      return isWanted
    })
    // Browsers show different things from where a row is saved in a way that there isn't.
    if (!isRight) refuse()
  }
}

const rewriteAll = async (pictures: readonly Pixels[], change: Change): Promise<Pixels[]> => {
  const changed: Pixels[] = []
  try {
    for (const { data, layout } of pictures) {
      // oxlint-disable-next-line no-await-in-loop
      changed.push({ data: await rewriteRows(data, layout, change), layout })
    }
  } catch {
    // They could all be read before, so what is missing is room for new ones.
    throw new Refusal("device")
  }
  return changed
}

/** Only looks whether the rows are right. */
export const checkRows = (pictures: readonly Pixels[]): Promise<void> =>
  readAll(pictures, () => false)

/**
 * Pixels that say themselves how see-through they are, in their last bytes. Where that is all the way,
 * nobody sees their color, which can be what somebody erased. It becomes zero.
 */
export const clearHidden = async (
  pictures: readonly Pixels[],
  numbers: number,
): Promise<Pixels[] | undefined> => {
  const size = (pictures[0]?.layout.bits ?? 0) >> 3
  const own = size - size / numbers
  /** Goes on to the next pixel from there that hides a color, or to the end. */
  const next = (row: Uint8Array, from: number): number => {
    for (let at = from; at < row.length; at += size) {
      let [color, alpha] = [0, 0]
      for (let index = 0; index < own; index += 1) color |= row[at + index] ?? 0
      for (let index = own; index < size; index += 1) alpha |= row[at + index] ?? 0
      if (alpha === 0 && color !== 0) return at
    }
    return row.length
  }
  let isHidden = false
  await readAll(pictures, (row) => {
    isHidden = next(row, 0) < row.length
    return !isHidden
  })
  if (!isHidden) return undefined
  return rewriteAll(pictures, (row) => {
    for (let at = next(row, 0); at < row.length; at = next(row, at + size)) {
      row.fill(0, at, at + own)
    }
  })
}

/** Reads and writes pixels that are one number of up to 8 bits. */
const small = (depth: number) => {
  const most = 2 ** depth - 1
  const shiftOf = (pixel: number) => 8 - depth - ((pixel * depth) & 7)
  return {
    read: (row: Uint8Array, pixel: number): number =>
      ((row[(pixel * depth) >> 3] ?? 0) >> shiftOf(pixel)) & most,
    write: (row: Uint8Array, pixel: number, value: number): void => {
      const [at, shift] = [(pixel * depth) >> 3, shiftOf(pixel)]
      row[at] = ((row[at] ?? 0) & ~(most << shift)) | (value << shift)
    },
  }
}

/** Rows end with a whole byte, so there can be bits behind the last pixel. They become zero. */
export const clearEnds = async (pictures: readonly Pixels[]): Promise<Pixels[] | undefined> => {
  const bits = pictures[0]?.layout.bits ?? 0
  if (bits >= 8) return undefined
  const behind = (across: number): number => 2 ** ((8 - ((across * bits) & 7)) & 7) - 1
  let isClear = true
  await readAll(pictures, (row, across) => {
    isClear = ((row.at(-1) ?? 0) & behind(across)) === 0
    return isClear
  })
  if (isClear) return undefined
  return rewriteAll(pictures, (row, across) => {
    const last = row.length - 1
    row[last] = (row[last] ?? 0) & ~behind(across)
  })
}

/** Which of the `count` colors in a list the pixels have. */
export const colorsIn = async (
  pictures: readonly Pixels[],
  depth: number,
  count: number,
): Promise<Set<number>> => {
  const { read } = small(depth)
  const found = new Uint8Array(256)
  await readAll(pictures, (row, across) => {
    for (let pixel = 0; pixel < across; pixel += 1) found[read(row, pixel)] = 1
    return found.subarray(0, count).includes(0)
  })
  return new Set([...found.keys()].filter((color) => found[color] === 1))
}

/** Gives pixels other places in the list of colors. */
export const moveColors = (
  pictures: readonly Pixels[],
  depth: number,
  to: (color: number) => number,
): Promise<Pixels[]> => {
  const { read, write } = small(depth)
  const places = Uint8Array.from({ length: 256 }, (_, color) => to(color))
  return rewriteAll(pictures, (row, across) => {
    for (let pixel = 0; pixel < across; pixel += 1) {
      write(row, pixel, places[read(row, pixel)] ?? 0)
    }
  })
}

/** The first so many colors, counted as numbers, are looked at to find one that is free. */
const counted = 2 ** 24

/** Reads and writes pixels that are one or three numbers, as bytes behind each other. */
const large = (size: number) => ({
  read: (row: Uint8Array, pixel: number): number => {
    let value = 0
    for (let at = pixel * size; at < (pixel + 1) * size; at += 1) {
      value = value * 256 + (row[at] ?? 0)
    }
    return value
  },
  write: (row: Uint8Array, pixel: number, value: number): void => {
    for (let index = 0; index < size; index += 1) {
      row[(pixel + 1) * size - 1 - index] = Math.floor(value / 256 ** index) & 255
    }
  },
})

/**
 * Pixels of one color can be see-through. Which one that is, nobody sees, so it becomes the first that
 * no other pixel has. `clear` is `undefined` if no pixel has it.
 */
export const moveClear = async (
  pictures: readonly Pixels[],
  clear: number,
): Promise<{ pictures: Pixels[] | undefined; clear: number | undefined }> => {
  const bits = pictures[0]?.layout.bits ?? 0
  const { read, write } = bits < 8 ? small(bits) : large(bits >> 3)
  const most = Math.min(counted, 2 ** bits)
  const taken = new Uint8Array(Math.ceil(most / 8))
  let isThere = false
  await readAll(pictures, (row, across) => {
    for (let pixel = 0; pixel < across; pixel += 1) {
      const value = read(row, pixel)
      if (value === clear) isThere = true
      else if (value < most) taken[value >> 3] = (taken[value >> 3] ?? 0) | (1 << (value & 7))
    }
    return true
  })
  if (!isThere) return { pictures: undefined, clear: undefined }
  let free = 0
  while (free < most && ((taken[free >> 3] ?? 0) >> (free & 7)) & 1) free += 1
  if (free === most || free === clear) return { pictures: undefined, clear }
  const changed = await rewriteAll(pictures, (row, across) => {
    for (let pixel = 0; pixel < across; pixel += 1) {
      if (read(row, pixel) === clear) write(row, pixel, free)
    }
  })
  return { pictures: changed, clear: free }
}
