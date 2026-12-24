import type { Block } from "./hunks.ts"
import { changed, skipped, type Fates } from "./ignore.ts"
import { pairsIn } from "./pairs.ts"
import type { Work } from "./work.ts"

/** What a row shows. `alike` lines differ only in what people chose to ignore. */
export const kinds = { same: 0, alike: 1, edited: 2, replaced: 3 } as const

export type Kind = (typeof kinds)[keyof typeof kinds]

/**
 * Three numbers for each row: the lines of the first and of the second text, counted from 0, and the
 * kind. A side without a line has -1. There can be hundreds of thousands, so these aren't objects.
 */
export type Rows = Int32Array

export const none = -1

export type Row = { first: number; second: number; kind: Kind }

export const rowAt = (rows: Rows, index: number): Row => ({
  first: rows[3 * index] ?? none,
  second: rows[3 * index + 1] ?? none,
  kind: (rows[3 * index + 2] ?? kinds.same) as Kind,
})

export type Layout = {
  /** Side by side: unrelated lines share a row if both sides have one. */
  split: Rows
  /** In one column: what was removed, and then what was added. An edited line has both in one row. */
  single: Rows
  counts: { removed: number; added: number; edited: number; alike: number }
}

/** Puts the lines of both texts next to each other. */
export const layOut = function* (
  first: readonly string[],
  second: readonly string[],
  fates: Fates,
): Work<Layout> {
  const split: number[] = []
  const single: number[] = []
  const counts = { removed: 0, added: 0, edited: 0, alike: 0 }

  const both = (from: number, start: number, kind: Kind) => {
    split.push(from, start, kind)
    single.push(from, start, kind)
  }

  const apart = ({ from, to, start, end }: Block) => {
    counts.removed += to - from
    counts.added += end - start
    for (let index = 0; index < Math.max(to - from, end - start); index += 1) {
      split.push(
        from + index < to ? from + index : none,
        start + index < end ? start + index : none,
        kinds.replaced,
      )
    }
    for (let line = from; line < to; line += 1) single.push(line, none, kinds.replaced)
    for (let line = start; line < end; line += 1) single.push(none, line, kinds.replaced)
  }

  let [from, start] = [0, 0]
  while (from < first.length || start < second.length) {
    if (from % 1024 === 0) yield
    let [to, end] = [from, start]
    while (fates.first[to] === changed) to += 1
    while (fates.second[end] === changed) end += 1
    if (to > from || end > start) {
      for (const [removed, added] of yield* pairsIn(first, second, { from, to, start, end })) {
        apart({ from, to: removed, start, end: added })
        both(removed, added, kinds.edited)
        counts.edited += 1
        from = removed + 1
        start = added + 1
      }
      apart({ from, to, start, end })
      ;[from, start] = [to, end]
      continue
    }
    const [isLess, isMore] = [fates.first[from] === skipped, fates.second[start] === skipped]
    if (isLess === isMore) {
      const isSame = first[from] === second[start]
      if (!isSame) counts.alike += 1
      both(from, start, isSame ? kinds.same : kinds.alike)
      from += 1
      start += 1
      continue
    }
    counts.alike += 1
    both(isLess ? from : none, isMore ? start : none, kinds.alike)
    if (isLess) from += 1
    else start += 1
  }
  return { split: Int32Array.from(split), single: Int32Array.from(single), counts }
}
