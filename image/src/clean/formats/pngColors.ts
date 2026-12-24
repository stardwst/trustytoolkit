import { unpack } from "../bytes.ts"

/** Rows that belong together. Each is saved as the difference to the one above it. */
export type Block = { across: number; down: number }

/** What a byte was changed by, from the ones to its left, above it, and above that to the left. */
const guess = (filter: number, left: number, above: number, corner: number): number => {
  if (filter === 0) return 0
  if (filter === 1) return left
  if (filter === 2) return above
  if (filter === 3) return (left + above) >> 1
  const one = Math.abs(above - corner)
  const two = Math.abs(left - corner)
  const three = Math.abs(left + above - 2 * corner)
  if (one <= two && one <= three) return left
  return two <= three ? above : corner
}

/**
 * Notes which colors of the list a picture uses, until it has `count` of them. A pixel is a number of
 * up to 8 bits.
 */
export const noteColors = async (
  packed: Uint8Array,
  blocks: readonly Block[],
  depth: number,
  count: number,
  used: Set<number>,
): Promise<void> => {
  const rows = blocks.filter(({ across, down }) => across > 0 && down > 0)
  const isAll = () => {
    for (let color = 0; color < count; color += 1) if (!used.has(color)) return false
    return true
  }
  let block = rows.shift()
  let left = block?.down ?? 0
  const sizeOf = (one: Block | undefined) => 1 + Math.ceil(((one?.across ?? 0) * depth) / 8)
  let line = new Uint8Array(sizeOf(block))
  let above = new Uint8Array(line.length)
  let filled = 0
  const seen = new Uint8Array(256)
  const read = (across: number) => {
    const filter = line[0] ?? 0
    for (let at = 1; at < line.length; at += 1) {
      const by = guess(
        filter,
        at > 1 ? (line[at - 1] ?? 0) : 0,
        above[at] ?? 0,
        at > 1 ? (above[at - 1] ?? 0) : 0,
      )
      line[at] = (line[at] ?? 0) + by
    }
    const most = 2 ** depth - 1
    for (let pixel = 0; pixel < across; pixel += 1) {
      const bit = pixel * depth
      seen[((line[1 + (bit >> 3)] ?? 0) >> (8 - depth - (bit & 7))) & most] = 1
    }
  }
  await unpack(packed, (piece) => {
    let at = 0
    while (at < piece.length && block) {
      const part = piece.subarray(at, at + line.length - filled)
      line.set(part, filled)
      filled += part.length
      at += part.length
      if (filled < line.length) break
      read(block.across)
      ;[line, above] = [above, line]
      filled = 0
      left -= 1
      if (left === 0) {
        block = rows.shift()
        left = block?.down ?? 0
        line = new Uint8Array(sizeOf(block))
        above = new Uint8Array(line.length)
      }
    }
    for (const [color, is] of seen.entries()) if (is === 1) used.add(color)
    return block !== undefined && !isAll()
  })
}
