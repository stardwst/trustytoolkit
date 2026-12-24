import { changesIn } from "./changes.ts"
import type { Block } from "./hunks.ts"
import { contentOf } from "./lines.ts"
import { lookOf } from "./looks.ts"
import type { Work } from "./work.ts"

/** A line that was removed, and the one that was added in its place. */
export type Pair = readonly [removed: number, added: number]

const wordsIn = /[\p{L}\p{M}\p{N}_]+|\P{White_Space}/gu

/** Lines are only looked at so far, to find out how much they are alike. */
const glance = 1000

type Sketch = { text: string; words: Map<string, number>; size: number }

const sketchOf = (line: string): Sketch => {
  const text = line.slice(0, glance).trim()
  const words = new Map<string, number>()
  let size = 0
  for (const [word] of text.matchAll(wordsIn)) {
    words.set(word, (words.get(word) ?? 0) + word.length)
    size += word.length
  }
  return { text, words, size }
}

const sharedEnds = (first: string, second: string): number => {
  const most = Math.min(first.length, second.length)
  let start = 0
  while (start < most && first[start] === second[start]) start += 1
  let end = 0
  while (end < most - start && first.at(-1 - end) === second.at(-1 - end)) end += 1
  return start + end
}

/** From 0 for lines with nothing in common to 1 for the same words. */
const likeness = (first: Sketch, second: Sketch): number => {
  if (first.size === 0 || second.size === 0) return 0
  let common = 0
  for (const [word, size] of first.words) common += Math.min(size, second.words.get(word) ?? 0)
  return Math.max(
    (2 * common) / (first.size + second.size),
    (2 * sharedEnds(first.text, second.text)) / (first.text.length + second.text.length),
  )
}

/** Below this, two lines are rather two different ones than one that was changed. */
const enough = 0.5

/** The pairs that are most alike, all taken together, without crossing. */
const bestPairs = (first: readonly string[], second: readonly string[]): Pair[] => {
  const [before, after] = [first.map(sketchOf), second.map(sketchOf)]
  const width = after.length + 1
  const sums = new Float64Array((before.length + 1) * width)
  const ways = new Uint8Array(sums.length)
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      const at = row * width + column
      const [one, other] = [before[row], after[column]]
      const alike = one && other ? likeness(one, other) : 0
      const [down = 0, right = 0] = [sums[at + width], sums[at + 1]]
      const both = alike >= enough ? alike + (sums[at + width + 1] ?? 0) : -1
      const best = Math.max(both, down, right)
      sums[at] = best
      ways[at] = best === both ? 0 : best === down ? 1 : 2
    }
  }
  const pairs: Pair[] = []
  let [row, column] = [0, 0]
  while (row < before.length && column < after.length) {
    const way = ways[row * width + column]
    if (way === 0) pairs.push([row, column])
    if (way !== 2) row += 1
    if (way !== 1) column += 1
  }
  return pairs
}

/** In larger blocks, lines are only compared with the one at the same place. */
const roomy = 2500

const nearPairs = (first: readonly string[], second: readonly string[]): Pair[] => {
  if (first.length * second.length <= roomy) return bestPairs(first, second)
  return first.flatMap((line, index): Pair[] => {
    const other = second[index]
    if (other === undefined || likeness(sketchOf(line), sketchOf(other)) < enough) return []
    return [[index, index]]
  })
}

/** Without numbers and signs, as in a list where every line got another number. */
const wordingOf = (line: string): string => line.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, " ")

/** Longer lines are only paired by how they start and end, as reading all of them would take long. */
const longest = 20_000

const looseKeys = [
  (line: string) => (line.length > longest ? undefined : lookOf(contentOf(line))),
  (line: string) => {
    if (line.length > longest) return undefined
    const wording = wordingOf(line)
    return wording.trim().length < 4 ? undefined : wording
  },
]

/** Splits a block at the pairs found in it, which are in order. */
const between = (block: Block, pairs: readonly Pair[]): Block[] => {
  const blocks: Block[] = []
  let { from, start } = block
  for (const [removed, added] of [...pairs, [block.to, block.end] as const]) {
    if (from < removed && start < added) blocks.push({ from, to: removed, start, end: added })
    from = removed + 1
    start = added + 1
  }
  return blocks
}

/**
 * Finds the lines in a block that were changed, and not removed or added as a whole: first those that
 * look the same, then those with the same words, then those that are alike.
 */
export const pairsIn = function* (
  first: readonly string[],
  second: readonly string[],
  whole: Block,
): Work<Pair[]> {
  const pairs: Pair[] = []
  let blocks = between(whole, [])
  for (const keyOf of looseKeys) {
    const rest: Block[] = []
    for (const block of blocks) {
      const { from, to, start, end } = block
      const { removed, added } = yield* changesIn(
        first.slice(from, to).map((line, index) => keyOf(line) ?? `\0${index}`),
        second.slice(start, end).map((line, index) => keyOf(line) ?? `\0\0${index}`),
      )
      const found: Pair[] = []
      let place = start
      removed.forEach((isRemoved, index) => {
        if (isRemoved === 1) return
        while (added[place - start] === 1) place += 1
        found.push([from + index, place])
        place += 1
      })
      for (const pair of found) pairs.push(pair)
      rest.push(...between(block, found))
    }
    blocks = rest
  }
  for (const { from, to, start, end } of blocks) {
    yield
    for (const [removed, added] of nearPairs(first.slice(from, to), second.slice(start, end))) {
      pairs.push([from + removed, start + added])
    }
  }
  return pairs.toSorted(([one], [other]) => one - other)
}
