import { describe, expect, it } from "@trustytoolkit/utils/test"

import { hintOf, lookOf } from "./looks.ts"

describe("lookOf", () => {
  it.each([
    ["a no-break space", "a\u00A0b", "a b"],
    ["a zero-width space", "a\u200Bb", "ab"],
    ["a mark that turns text around", "a\u202Eb", "ab"],
    ["another form of é", "caf\u00E9", "cafe\u0301"],
    ["tabs and spaces", "\tif", "    if"],
    ["Cyrillic and Latin letters", "\u0430\u0441\u0435", "ace"],
    ["Greek and Latin letters", "\u039F\u039A", "OK"],
    ["dashes", "a \u2013 b", "a - b"],
    ["quotes", "\u201Cit\u2019s\u201D", '"it\'s"'],
    ["a byte order mark", "\uFEFFa", "a"],
  ])("is the same with %s", (_, first, second) => {
    expect(first).not.toBe(second)
    expect(lookOf(first)).toBe(lookOf(second))
  })

  it.each([
    ["other letters", "a", "b"],
    ["capitals", "a", "A"],
    ["accents", "e", "é"],
    ["small numbers", "x2", "x²"],
  ])("differs with %s", (_, first, second) => {
    expect(lookOf(first)).not.toBe(lookOf(second))
  })
})

describe("hintOf", () => {
  it("names only what differs, and counts it", () => {
    expect(hintOf("a\tb", "a    b")).toEqual({
      first: [{ character: "\t", code: "U+0009", count: 1 }],
      second: [{ character: " ", code: "U+0020", count: 4 }],
    })
  })

  it("can have nothing on one side", () => {
    expect(hintOf("ab", "a\u200Bb")).toEqual({
      first: [],
      second: [{ character: "\u200B", code: "U+200B", count: 1 }],
    })
  })
})
