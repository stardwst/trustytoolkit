import { describe, expect, it } from "@trustytoolkit/utils/test"

import { placeOf } from "./place.ts"

describe("placeOf", () => {
  it.each([
    ["abc", 1, 1, 2],
    ["a\nbc", 3, 2, 2],
    ["a\r\nbc", 3, 2, 1],
    ["a\rbc", 2, 2, 1],
    ["\n\n", 2, 3, 1],
    ["🎉🎉x", 4, 1, 3],
  ])("finds %j at %d", (text, offset, line, column) => {
    expect(placeOf(text, offset)).toMatchObject({ line, column })
  })

  it("shows what is around it, on the same line", () => {
    expect(placeOf('{\n  "a": tru,\n}', 9)).toEqual({
      line: 2,
      column: 8,
      before: '  "a": ',
      mark: "t",
      after: "ru,",
    })
    expect(placeOf("[1,", 3)).toMatchObject({ before: "[1,", mark: "", after: "" })
  })

  it("marks more than a character, if asked", () => {
    expect(placeOf('{"a":1}', 1, 3)).toMatchObject({ before: "{", mark: '"a"', after: ":1}" })
    const { mark, after } = placeOf(`"${"a".repeat(98)}":1`, 0, 100)
    expect([mark, after]).toEqual([`"${"a".repeat(59)}…`, ":1"])
  })

  it("cuts long lines, and no character in half", () => {
    const { before, mark, after } = placeOf(`${"🎉".repeat(40)}x${"🎉".repeat(40)}`, 80)
    expect({ before, mark, after }).toEqual({
      before: `…${"🎉".repeat(15)}`,
      mark: "x",
      after: `${"🎉".repeat(10)}…`,
    })
    expect(placeOf(`x${"🎉".repeat(40)}y`, 41 + 30).before.isWellFormed()).toBe(true)
  })
})
