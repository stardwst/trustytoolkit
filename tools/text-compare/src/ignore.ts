import { changesIn } from "./changes.ts"
import type { Work } from "./work.ts"

export type Ignore = {
  /** Capitals and small letters are the same. */
  case: boolean
  /** Spaces and tabs before a line break, and which line break it is. */
  ends: boolean
  /** All white space. */
  space: boolean
  /** Lines with nothing but white space, wherever there are more of them. */
  blank: boolean
}

export const nothingIgnored: Ignore = { case: false, ends: false, space: false, blank: false }

export const isBlank = (line: string): boolean => !/\P{White_Space}/u.test(line)

/** What has to be the same for two lines to count as equal. */
const keyOf = (line: string, ignore: Ignore): string => {
  const kept = ignore.space
    ? line.replace(/\p{White_Space}+/gu, "")
    : ignore.ends
      ? line.slice(0, endOfText(line))
      : line
  // A capital sigma becomes one of two small ones, by where it stands in a word.
  return ignore.case ? kept.toLowerCase().replaceAll("\u03C2", "\u03C3") : kept
}

/** Goes backwards, as a pattern would start over at each space in a long line. */
const endOfText = (line: string): number => {
  let end = line.length
  while (end > 0 && isBlank(line[end - 1] ?? "")) end -= 1
  return end
}

/** What became of each line. The numbers are those of `Changes`, and one for ignored lines. */
export const stays = 0
export const changed = 1
export const skipped = 2

export type Fates = { first: Uint8Array; second: Uint8Array }

/** Puts what is known about some lines back among all of them. */
const spread = (places: readonly number[], fates: Uint8Array, length: number): Uint8Array => {
  const all = new Uint8Array(length).fill(skipped)
  places.forEach((place, index) => {
    all[place] = fates[index] ?? stays
  })
  return all
}

/** Compares lines, and leaves out what people chose to ignore. */
export const compareLines = function* (
  first: readonly string[],
  second: readonly string[],
  ignore: Ignore,
): Work<Fates> {
  const [before = [], after = []] = [first, second].map((lines) =>
    lines.flatMap((line, place) => (ignore.blank && isBlank(line) ? [] : [place])),
  )
  const { removed, added } = yield* changesIn(
    before.map((place) => keyOf(first[place] ?? "", ignore)),
    after.map((place) => keyOf(second[place] ?? "", ignore)),
  )
  return {
    first: spread(before, removed, first.length),
    second: spread(after, added, second.length),
  }
}
