import { compare, type Changes } from "./difference.ts"
import { slide } from "./slide.ts"
import type { Work } from "./work.ts"

/** Gives equal entries the same number, over both sides. */
const numbersOf = (first: readonly string[], second: readonly string[]) => {
  const known = new Map<string, number>()
  const [before, after] = [first, second].map((entries) =>
    Int32Array.from(entries, (entry) => {
      const number = known.get(entry) ?? known.size
      if (number === known.size) known.set(entry, number)
      return number
    }),
  )
  const blanks = new Set<number>()
  for (const [entry, number] of known) if (entry.trim() === "") blanks.add(number)
  return { before: before ?? new Int32Array(), after: after ?? new Int32Array(), blanks }
}

/** Compares lists of lines or of words, with as few changes as possible. */
export const changesIn = function* (
  first: readonly string[],
  second: readonly string[],
): Work<Changes> {
  const { before, after, blanks } = numbersOf(first, second)
  return slide(before, after, yield* compare(before, after), blanks)
}
