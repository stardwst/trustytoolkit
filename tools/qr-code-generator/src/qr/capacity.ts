/** How much of a code can be covered or damaged: about 7, 15, 25 and 30 percent. */
export type Level = "L" | "M" | "Q" | "H"

export const levels = ["L", "M", "Q", "H"] as const satisfies readonly Level[]

/** A code's size, from 1 to 40. Each has four squares more on a side than the one before. */
export const versions = Array.from({ length: 40 }, (_, index) => index + 1)

export const sizeOf = (version: number): number => version * 4 + 17

/**
 * Table 9 of ISO/IEC 18004: for versions 1 to 40, the bytes for correction in each block, and the
 * number of blocks.
 */
const table: Record<Level, { correction: readonly number[]; blocks: readonly number[] }> = {
  L: {
    correction: [
      7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30,
      26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    ],
    blocks: [
      1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14,
      15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
    ],
  },
  M: {
    correction: [
      10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28,
      28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
    ],
    blocks: [
      1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25,
      26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
    ],
  },
  Q: {
    correction: [
      13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30,
      30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    ],
    blocks: [
      1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34,
      34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68,
    ],
  },
  H: {
    correction: [
      17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30,
      30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    ],
    blocks: [
      1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37,
      40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81,
    ],
  },
}

/** Where the small squares for alignment are, on both axes. */
export const alignments = (version: number): number[] => {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const last = sizeOf(version) - 7
  const step = version === 32 ? 26 : Math.ceil((last - 6) / (count - 1) / 2) * 2
  return [6, ...Array.from({ length: count - 1 }, (_, index) => last - step * (count - 2 - index))]
}

/** The bits that are left for data and its correction, beside the fixed patterns. */
const room = (version: number): number => {
  const size = sizeOf(version)
  const count = alignments(version).length
  const corners = 3 * 64
  const timing = 2 * (size - 16)
  // Three would be on the corners, and those on a timing line share five squares with it.
  const aligned = count === 0 ? 0 : (count ** 2 - 3) * 25 - (count - 2) * 2 * 5
  const format = 31
  const numbered = version < 7 ? 0 : 36
  return size ** 2 - corners - timing - aligned - format - numbered
}

export type Blocks = {
  count: number
  /** Bytes for correction in each. */
  correction: number
  /** Bytes in all of them, with correction. */
  total: number
  /** Bytes for data in all of them. */
  data: number
}

export const blocksOf = (version: number, level: Level): Blocks => {
  const { correction: corrections, blocks } = table[level]
  const correction = corrections[version - 1]
  const count = blocks[version - 1]
  if (correction === undefined || count === undefined) throw new Error(`No version ${version}.`)
  const total = Math.floor(room(version) / 8)
  return { count, correction, total, data: total - count * correction }
}
