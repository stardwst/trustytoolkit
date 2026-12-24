import { checksum } from "./chunk.ts"
import type { Chunk } from "./inspect.ts"

/** The header of a PNG. `type` says how colors are saved, and `depth` how many bits each number has. */
export type Header = {
  width: number
  height: number
  depth: number
  type: number
  interlaced: boolean
}

/** How many numbers a pixel has, and how many bits these can take up, by the way colors are saved. */
export const kinds: Record<number, { numbers: number; depths: number[] }> = {
  0: { numbers: 1, depths: [1, 2, 4, 8, 16] },
  2: { numbers: 3, depths: [8, 16] },
  3: { numbers: 1, depths: [1, 2, 4, 8] },
  4: { numbers: 2, depths: [8, 16] },
  6: { numbers: 4, depths: [8, 16] },
}

/** `undefined` if no PNG can have it. */
export const headerIn = (data: Uint8Array): Header | undefined => {
  if (data.length !== 13) return undefined
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const [width, height] = [view.getUint32(0), view.getUint32(4)]
  const [depth = 0, type = 0, packing, filter, interlace = 0] = data.subarray(8)
  const isKnown = kinds[type]?.depths.includes(depth) && packing === 0 && filter === 0
  if (!isKnown || interlace > 1 || width === 0 || height === 0) return undefined
  return { width, height, depth, type, interlaced: interlace === 1 }
}

export const bitsOf = ({ depth, type }: Header): number => depth * (kinds[type]?.numbers ?? 0)

/** Pixels that are saved together: where they start, how far apart they are, and how many there are. */
export type Round = {
  left: number
  top: number
  across: number
  down: number
  columns: number
  rows: number
}

/** Where the seven rounds of an interlaced picture start, and how far apart their pixels are. */
const interlaced = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

/** The rounds that a picture is saved in. It is a single one unless it is interlaced. */
export const roundsOf = (
  header: Header,
  { width, height }: { width: number; height: number } = header,
): Round[] =>
  (header.interlaced ? interlaced : [[0, 0, 1, 1] as const]).map(([left, top, across, down]) => ({
    left,
    top,
    across,
    down,
    columns: Math.max(0, Math.ceil((width - left) / across)),
    rows: Math.max(0, Math.ceil((height - top) / down)),
  }))

/** How many bytes a row takes up once it is unpacked. The first says how the others are saved. */
export const rowSize = (header: Header, columns: number): number =>
  1 + Math.ceil((columns * bitsOf(header)) / 8)

/** How many bytes the pixels take up once they are unpacked. */
export const sizeOf = (header: Header, size?: { width: number; height: number }): number =>
  roundsOf(header, size).reduce(
    (sum, { columns, rows }) => sum + (columns > 0 ? rows * rowSize(header, columns) : 0),
    0,
  )

/** Whether a part is as it was written, which the checksum behind it tells. */
export const isSound = (bytes: Uint8Array, { start, end }: Chunk): boolean =>
  checksum(bytes.subarray(start + 4, end - 4)) ===
  new DataView(bytes.buffer, bytes.byteOffset + end - 4, 4).getUint32(0)
