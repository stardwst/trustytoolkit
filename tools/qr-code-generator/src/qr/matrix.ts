import { alignments, sizeOf, type Level } from "./capacity.ts"

/** The squares of a code, row by row, without the margin: 1 is dark. */
export type Matrix = { size: number; squares: Uint8Array }

type Draft = Matrix & {
  /** 1 for the patterns that are there in each code, and that no mask changes. */
  fixed: Uint8Array
}

const put = ({ size, squares, fixed }: Draft, x: number, y: number, dark: boolean) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return
  squares[y * size + x] = dark ? 1 : 0
  fixed[y * size + x] = 1
}

/** Squares around a center, each ring in one color. */
const target = (
  draft: Draft,
  [x, y]: readonly [number, number],
  reach: number,
  light: number[],
) => {
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      put(draft, x + dx, y + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))))
    }
  }
}

/** Appends the rest of a division by `divisor`, from which scanners correct these few bits. */
const checked = (value: number, divisor: number, length: number): number => {
  let rest = value
  for (let step = 0; step < length; step += 1)
    rest = (rest << 1) ^ ((rest >>> (length - 1)) * divisor)
  return (value << length) | rest
}

const levelBits: Record<Level, number> = { L: 1, M: 0, Q: 3, H: 2 }

const drawFormat = (draft: Draft, level: Level, mask: number) => {
  const { size } = draft
  const bits = checked((levelBits[level] << 3) | mask, 0x537, 10) ^ 0x5412
  for (let index = 0; index < 15; index += 1) {
    const dark = ((bits >>> index) & 1) === 1
    // Once around the upper left corner, past the timing lines…
    if (index < 8) put(draft, 8, index < 6 ? index : index + 1, dark)
    else put(draft, index === 8 ? 7 : 14 - index, 8, dark)
    // …and once split between the other two.
    if (index < 8) put(draft, size - 1 - index, 8, dark)
    else put(draft, 8, size - 15 + index, dark)
  }
  put(draft, 8, size - 8, true)
}

const drawVersion = (draft: Draft, version: number) => {
  if (version < 7) return
  const bits = checked(version, 0x1f25, 12)
  for (let index = 0; index < 18; index += 1) {
    const dark = ((bits >>> index) & 1) === 1
    const along = Math.floor(index / 3)
    const across = draft.size - 11 + (index % 3)
    put(draft, along, across, dark)
    put(draft, across, along, dark)
  }
}

const drawPatterns = (version: number, level: Level): Draft => {
  const size = sizeOf(version)
  const area = size ** 2
  const draft = { size, squares: new Uint8Array(area), fixed: new Uint8Array(area) }
  for (let index = 0; index < size; index += 1) {
    put(draft, 6, index, index % 2 === 0)
    put(draft, index, 6, index % 2 === 0)
  }

  const corners = [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const
  corners.forEach((corner) => target(draft, corner, 4, [2, 4]))

  const lines = alignments(version)
  const last = size - 7
  for (const y of lines) {
    for (const x of lines) {
      const taken = (x === 6 && (y === 6 || y === last)) || (x === last && y === 6)
      if (!taken) target(draft, [x, y], 2, [1])
    }
  }

  drawVersion(draft, version)
  // Which mask it is comes later. For now, this keeps its place free.
  drawFormat(draft, level, 0)
  return draft
}

/** Fills the free squares, in columns of two from the right, up and down by turns. */
const drawData = ({ size, squares, fixed }: Draft, bytes: Uint8Array) => {
  let bit = 0
  let up = true
  for (let right = size - 1; right > 0; right -= 2) {
    // The timing line has a column of its own.
    if (right === 6) right = 5
    for (let step = 0; step < size; step += 1) {
      const y = up ? size - 1 - step : step
      for (const x of [right, right - 1]) {
        const index = y * size + x
        if (fixed[index]) continue
        squares[index] = ((bytes[bit >>> 3] ?? 0) >>> (7 - (bit & 7))) & 1
        bit += 1
      }
    }
    up = !up
  }
}

/** The standard's eight patterns, which turn over squares to break up what confuses scanners. */
const masks: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

const masked = ({ size, squares, fixed }: Draft, isTurned: (x: number, y: number) => boolean) =>
  squares.map((dark, index) =>
    fixed[index] === 0 && isTurned(index % size, Math.floor(index / size)) ? 1 - dark : dark,
  )

/** 1:1:3:1:1 with four light squares on a side, which looks like a corner. As bits, 11 of them. */
const lookalikes = new Set([0b00001011101, 0b10111010000])

/** How hard one row or column is to read: long runs of one color, and what looks like a corner. */
const penaltyOfLine = (squares: Uint8Array, start: number, step: number, size: number): number => {
  let penalty = 0
  let run = 0
  let color = -1
  let recent = 0
  // Four more on each side, as the margin counts for the corners.
  for (let index = -4; index < size + 4; index += 1) {
    const inside = index >= 0 && index < size
    const dark = inside ? (squares[start + index * step] ?? 0) : 0
    recent = ((recent << 1) | dark) & 0x7ff
    if (index >= 6 && lookalikes.has(recent)) penalty += 40
    if (!inside) continue
    run = dark === color ? run + 1 : 1
    color = dark
    if (run === 5) penalty += 3
    else if (run > 5) penalty += 1
  }
  return penalty
}

const penaltyOf = ({ size, squares }: Matrix): number => {
  let penalty = 0
  let darks = 0
  for (let line = 0; line < size; line += 1) {
    penalty += penaltyOfLine(squares, line * size, 1, size)
    penalty += penaltyOfLine(squares, line, size, size)
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x
      const dark = squares[index] ?? 0
      darks += dark
      if (x === size - 1 || y === size - 1) continue
      const same =
        dark === squares[index + 1] &&
        dark === squares[index + size] &&
        dark === squares[index + size + 1]
      if (same) penalty += 3
    }
  }
  // Ten for each five percent away from half dark and half light.
  return penalty + Math.floor(Math.abs((darks / size ** 2) * 100 - 50) / 5) * 10
}

/** Draws a code from its protected bytes, with the mask that is easiest to read. */
export const draw = (version: number, level: Level, bytes: Uint8Array): Matrix => {
  const draft = drawPatterns(version, level)
  drawData(draft, bytes)
  const drawn = masks.map((mask, index) => {
    const result = { ...draft, squares: masked(draft, mask) }
    drawFormat(result, level, index)
    return { size: draft.size, squares: result.squares }
  })
  const penalties = drawn.map(penaltyOf)
  const best = drawn[penalties.indexOf(Math.min(...penalties))]
  if (best === undefined) throw new Error("There is no mask.")
  return best
}
