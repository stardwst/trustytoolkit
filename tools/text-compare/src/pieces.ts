import { changesIn } from "./changes.ts"
import { chunksOf, gapAfter, gapBefore, isGap } from "./chunks.ts"
import { blocksOf } from "./hunks.ts"
import { lookOf } from "./looks.ts"
import type { Work } from "./work.ts"

/** A part of two lines. Between two that are the same, there is one that differs. */
export type Piece = { first: string; second: string; isSame: boolean }

/** Longer texts are too much to compare word by word in one go. */
const near = 40_000

/** Longer texts aren't looked at for being hard to tell apart. */
const longest = 20_000

const words = new Intl.Segmenter(undefined, { granularity: "word" })
const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** Longer words are codes or data, where a small change shouldn't mark all of it. */
const longWord = 64

const wordsOf = (text: string): string[] =>
  Array.from(words.segment(text), ({ segment }) => segment).flatMap((word) =>
    word.length > longWord ? chunksOf(word, 16) : [word],
  )

/** Where two texts begin to differ, and where what follows is the same again. */
const middleOf = (first: string, second: string) => {
  const most = Math.min(first.length, second.length)
  let start = 0
  while (start < most && first.charCodeAt(start) === second.charCodeAt(start)) start += 1
  while (start > 0 && !(isGap(first, start) && isGap(second, start))) start -= 1
  let [before, after] = [first.length, second.length]
  while (
    before > start &&
    after > start &&
    first.charCodeAt(before - 1) === second.charCodeAt(after - 1)
  ) {
    before -= 1
    after -= 1
  }
  while (before < first.length && !(isGap(first, before) && isGap(second, after))) {
    before += 1
    after += 1
  }
  return { start, before, after }
}

/** What two texts have between what is the same at both ends. */
export const differing = (first: string, second: string): [first: string, second: string] => {
  const { start, before, after } = middleOf(first, second)
  return [first.slice(start, before), second.slice(start, after)]
}

/** Whether two texts are hard to tell apart. Only what differs matters, and only if it is short. */
export const looksSame = (first: string, second: string): boolean => {
  const [before, after] = differing(first, second)
  return Math.max(before.length, after.length) <= longest && lookOf(before) === lookOf(after)
}

const same = (text: string): Piece => ({ first: text, second: text, isSame: true })
const different = (first: string, second: string): Piece => ({ first, second, isSame: false })

const cut = (text: string): string[] => Array.from(letters.segment(text), ({ segment }) => segment)

/** Marks only some letters where the rest of a word is the same, and the word as a whole otherwise. */
const narrow = (first: string, second: string): Piece[] => {
  if (first === "" || second === "") return [different(first, second)]
  const { start, before, after } = middleOf(first, second)
  const shared = first.slice(0, start)
  const rest = first.slice(before)
  if (Math.max(first.length, second.length) <= longWord && lookOf(first) !== lookOf(second)) {
    const most = Math.min(cut(first).length, cut(second).length)
    if (2 * (cut(shared).length + cut(rest).length) < most) return [different(first, second)]
  }
  return [
    same(shared),
    different(first.slice(start, before), second.slice(start, after)),
    same(rest),
  ]
}

/** Compares lists of words or of longer parts, and gives what lies between the changes too. */
const piecesIn = function* (
  before: readonly string[],
  after: readonly string[],
  compare: (first: string, second: string) => Work<Piece[]>,
): Work<Piece[]> {
  const pieces: Piece[] = []
  let at = 0
  for (const { from, to, start, end } of blocksOf(yield* changesIn(before, after))) {
    pieces.push(same(before.slice(at, from).join("")))
    const found = yield* compare(before.slice(from, to).join(""), after.slice(start, end).join(""))
    for (const piece of found) pieces.push(piece)
    at = to
  }
  pieces.push(same(before.slice(at).join("")))
  return pieces
}

const inWords = (first: string, second: string): Work<Piece[]> =>
  // oxlint-disable-next-line require-yield -- It is quick, but `piecesIn` takes long work too.
  piecesIn(wordsOf(first), wordsOf(second), function* (one, other) {
    return narrow(one, other)
  })

/** How much of a comparison of two long parts to keep, in each text. */
type Kept = { count: number; first: number; second: number }

/** Near the end of the parts, what is in common may have its counterpart in the next ones. */
const sure = 0.8 * near

const surePart = (pieces: readonly Piece[]): Kept | undefined => {
  let kept: Kept | undefined
  let [first, second] = [0, 0]
  for (const [index, piece] of pieces.entries()) {
    first += piece.first.length
    second += piece.second.length
    if (Math.max(first, second) > sure) break
    if (piece.isSame) kept = { count: index + 1, first, second }
  }
  return kept && Math.max(kept.first, kept.second) > near / 2 ? kept : undefined
}

/**
 * Compares two long texts from start to end, as much at a time as is quick. That can mark more than
 * the fewest possible changes, but nothing that differs is left out.
 */
const inTurns = function* (first: string, second: string): Work<Piece[]> {
  const pieces: Piece[] = []
  let [from, start] = [0, 0]
  while (from < first.length && start < second.length) {
    const to = gapBefore(first, from + near)
    const end = gapBefore(second, start + near)
    const found = yield* inWords(first.slice(from, to), second.slice(start, end))
    const isLast = to === first.length && end === second.length
    const kept = isLast ? undefined : surePart(found)
    for (const piece of found.slice(0, kept?.count)) pieces.push(piece)
    from = kept ? from + kept.first : to
    start = kept ? start + kept.second : end
    yield
  }
  pieces.push(different(first.slice(from), second.slice(start)))
  return pieces
}

const compareTexts = function* (first: string, second: string): Work<Piece[]> {
  if (Math.max(first.length, second.length) <= near) return yield* inWords(first, second)
  const { start, before, after } = middleOf(first, second)
  const middle = yield* inTurns(first.slice(start, before), second.slice(start, after))
  return [same(first.slice(0, start)), ...middle, same(first.slice(before))]
}

const chunkSize = (length: number): number =>
  Math.max(256, 2 ** Math.ceil(Math.log2(length / 50_000)))

const compareLong = (first: string, second: string): Work<Piece[]> => {
  const size = chunkSize(Math.max(first.length, second.length))
  return piecesIn(chunksOf(first, size, true), chunksOf(second, size, true), compareTexts)
}

/** Drops what is empty, and joins neighbors of the same kind. */
const joined = (pieces: readonly Piece[]): Piece[] => {
  const all: { isSame: boolean; first: string[]; second: string[] }[] = []
  for (const { first, second, isSame } of pieces) {
    if (first === "" && second === "") continue
    const last = all.at(-1)
    if (last?.isSame === isSame) {
      last.first.push(first)
      last.second.push(second)
    } else all.push({ isSame, first: [first], second: [second] })
  }
  return all.map(({ isSame, first, second }) => ({
    isSame,
    first: first.join(""),
    second: second.join(""),
  }))
}

/** So much before and after the changes takes part, so that words aren't cut where only their end changed. */
const around = 500

/** Finds every place where two lines differ. */
export const piecesOf = function* (first: string, second: string): Work<Piece[]> {
  const { start, before, after } = middleOf(first, second)
  const from = gapBefore(first, start - around)
  const rest = first.length - gapAfter(first, before + around)
  const one = first.slice(from, first.length - rest)
  const other = second.slice(from, second.length - rest)
  const isLong = Math.max(before, after) - start > near
  const middle = yield* isLong ? compareLong(one, other) : inWords(one, other)
  return joined([same(first.slice(0, from)), ...middle, same(first.slice(first.length - rest))])
}
