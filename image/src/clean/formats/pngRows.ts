import { join, unpack, type Bytes } from "../bytes.ts"

/** Rows that belong together. Each is saved as the difference to the one above it. */
export type Block = { across: number; down: number }

/** How the rows of a picture are saved, and how many bits a pixel has. */
export type Layout = { blocks: readonly Block[]; bits: number }

/** There are five ways to save a row. The first byte of each says which. */
const lastFilter = 4

const closest = (left: number, above: number, corner: number): number => {
  const one = Math.abs(above - corner)
  const two = Math.abs(left - corner)
  const three = Math.abs(left + above - 2 * corner)
  if (one <= two && one <= three) return left
  return two <= three ? above : corner
}

/**
 * Turns differences back into the row they are of. They are to the pixel on the left, which is `step`
 * bytes away, to the one above, or to both.
 */
const restore = (row: Uint8Array, above: Uint8Array, filter: number, step: number): void => {
  const { length } = row
  if (filter === 1) {
    for (let at = step; at < length; at += 1) row[at] = (row[at] ?? 0) + (row[at - step] ?? 0)
  } else if (filter === 2) {
    for (let at = 0; at < length; at += 1) row[at] = (row[at] ?? 0) + (above[at] ?? 0)
  } else if (filter === 3) {
    for (let at = 0; at < length; at += 1) {
      const left = at < step ? 0 : (row[at - step] ?? 0)
      row[at] = (row[at] ?? 0) + ((left + (above[at] ?? 0)) >> 1)
    }
  } else if (filter === 4) {
    for (let at = 0; at < length; at += 1) {
      const left = at < step ? 0 : (row[at - step] ?? 0)
      const corner = at < step ? 0 : (above[at - step] ?? 0)
      row[at] = (row[at] ?? 0) + closest(left, above[at] ?? 0, corner)
    }
  }
}

/** The differences of a row, with the way they are saved in front. */
const differences = (
  row: Uint8Array,
  above: Uint8Array,
  filter: number,
  step: number,
): Uint8Array => {
  const result = new Uint8Array(row.length + 1)
  result[0] = filter
  for (let at = 0; at < row.length; at += 1) {
    const left = at < step ? 0 : (row[at - step] ?? 0)
    const up = above[at] ?? 0
    const corner = at < step ? 0 : (above[at - step] ?? 0)
    const by = [0, left, up, (left + up) >> 1][filter] ?? closest(left, up, corner)
    result[at + 1] = (row[at] ?? 0) - by
  }
  return result
}

type Row = {
  /** The bytes of the pixels. They change with the next row. */
  data: Uint8Array
  across: number
  filter: number
  /** Whether it is the first of its block. */
  first: boolean
}

/** Says whether the bytes that came so far can be rows. */
type Reader = (piece: Uint8Array) => boolean

const stepOf = ({ bits }: Layout): number => Math.max(1, bits >> 3)

/** Hands on each row of a picture, until `use` returns `false`, as it has seen enough. */
const createReader = (layout: Layout, use: (row: Row) => boolean): Reader => {
  const blocks = layout.blocks.filter(({ across, down }) => across > 0 && down > 0)
  const step = stepOf(layout)
  let block = blocks.shift()
  let done = 0
  let filled = 0
  let isWanted = true
  const start = () => new Uint8Array(1 + Math.ceil(((block?.across ?? 0) * layout.bits) / 8))
  let [line, above] = [start(), start()]
  return (piece) => {
    let at = 0
    while (at < piece.length && block) {
      const count = Math.min(piece.length - at, line.length - filled)
      // Of a row that nobody wants, only the first byte is looked at.
      if (isWanted) line.set(piece.subarray(at, at + count), filled)
      else if (filled === 0) line[0] = piece[at] ?? 0
      filled += count
      at += count
      if (filled < line.length) break
      filled = 0
      const filter = line[0] ?? 0
      if (filter > lastFilter) return false
      if (isWanted) {
        const data = line.subarray(1)
        restore(data, above.subarray(1), filter, step)
        isWanted = use({ data, across: block.across, filter, first: done === 0 })
      }
      ;[line, above] = [above, line]
      done += 1
      if (done === block.down) {
        block = blocks.shift()
        done = 0
        ;[line, above] = [start(), start()]
      }
    }
    return true
  }
}

/**
 * Looks at the rows of a picture, until `use` returns `false`, as it has seen enough. The answer is
 * whether each row is saved in a way that there is.
 */
export const readRows = async (
  packed: Uint8Array,
  layout: Layout,
  use: (data: Uint8Array, across: number) => boolean,
): Promise<boolean> => {
  const read = createReader(layout, ({ data, across }) => use(data, across))
  return unpack(packed, read)
}

/**
 * Packs a picture again after `change` had each of its rows. They are saved in the same way as before,
 * and a few at a time, so that a big picture never has to be there as a whole.
 */
export const rewriteRows = async (
  packed: Uint8Array,
  layout: Layout,
  change: (data: Uint8Array, across: number) => void,
): Promise<Bytes> => {
  const step = stepOf(layout)
  let ready: Uint8Array[] = []
  let above = new Uint8Array()
  const read = createReader(layout, ({ data, across, filter, first }) => {
    const row = new Uint8Array(data)
    change(row, across)
    ready.push(differences(row, first ? new Uint8Array(row.length) : above, filter, step))
    above = row
    return true
  })
  const rows = new TransformStream<Uint8Array, Uint8Array<ArrayBuffer>>({
    transform: (piece, controller) => {
      read(piece)
      controller.enqueue(join(...ready))
      ready = []
    },
  })
  const result = new Blob([new Uint8Array(packed)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .pipeThrough(rows)
    .pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(result).arrayBuffer())
}
