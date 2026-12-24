import type { Changes } from "./difference.ts"

/** Lines from `from` to before `to` in the first text, and from `start` to before `end` in the second. */
export type Block = { from: number; to: number; start: number; end: number }

/** The places where the texts differ. Between them, both have the same number of lines. */
export const blocksOf = ({ removed, added }: Changes): Block[] => {
  const blocks: Block[] = []
  let from = 0
  let start = 0
  while (from < removed.length || start < added.length) {
    let to = from
    let end = start
    while (removed[to] === 1) to += 1
    while (added[end] === 1) end += 1
    if (to > from || end > start) blocks.push({ from, to, start, end })
    from = to + 1
    start = end + 1
  }
  return blocks
}
