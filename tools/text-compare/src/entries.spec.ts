import { describe, expect, it } from "@trustytoolkit/utils/test"

import { entriesOf, mostEntries } from "./entries.ts"
import { kinds, type Rows } from "./rows.ts"

/** A row for each sign: a dot for equal lines, anything else for a difference. */
const rowsOf = (signs: string): Rows =>
  Int32Array.from(
    [...signs].flatMap((sign, at) => [at, at, sign === "." ? kinds.same : kinds.replaced]),
  )

const shown = (signs: string, ...opened: number[]) => {
  const { list, folds } = entriesOf(rowsOf(signs), new Set(opened))
  return Array.from(list, (entry) => (entry < 0 ? `(${folds.get(entry)?.count})` : entry)).join(" ")
}

describe("entriesOf", () => {
  it.each([
    ["shows everything where little is equal", "x.........x", "0 1 2 3 4 5 6 7 8 9 10"],
    ["hides what is far from a difference", "x..........x", "0 1 2 3 (4) 8 9 10 11"],
    ["hides the start and the end", ".......x.......", "(4) 4 5 6 7 8 9 10 (4)"],
    ["has nothing to show", "", ""],
  ])("%s", (_, signs, expected) => {
    expect(shown(signs)).toBe(expected)
  })

  it("shows what a person has opened", () => {
    expect(shown("x..........x.......", 4)).toBe("0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 (4)")
  })

  it("stops at some point", () => {
    const { list, isCut } = entriesOf(rowsOf("x".repeat(mostEntries + 1)), new Set())
    expect([list.length, isCut]).toEqual([mostEntries, true])
    expect(entriesOf(rowsOf("x".repeat(mostEntries)), new Set()).isCut).toBe(false)
  })
})
