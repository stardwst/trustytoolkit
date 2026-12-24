import { describe, expect, it } from "@trustytoolkit/utils/test"

import { hintOf, lookOf, spotsIn } from "./looks.ts"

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
      first: { named: [{ character: "\t", code: "U+0009", count: 1 }], more: 0 },
      second: { named: [{ character: " ", code: "U+0020", count: 4 }], more: 0 },
    })
  })

  it("can have nothing on one side", () => {
    expect(hintOf("ab", "a\u200Bb")).toEqual({
      first: { named: [], more: 0 },
      second: { named: [{ character: "\u200B", code: "U+200B", count: 1 }], more: 0 },
    })
  })

  it("counts what it doesn't name", () => {
    const { first, second } = hintOf("HOTEXMABC", "НОТЕХМАВС")
    expect([first.named.length, first.more]).toEqual([6, 3])
    expect([second.named.length, second.more]).toEqual([6, 3])
  })
})

describe("spotsIn", () => {
  it.each([
    ["a zero-width space before a changed number", "\u200B100", "200", ["\u200B"], []],
    ["a no-break space before a changed number", "\u00A010", " 20", ["\u00A0"], [" "]],
    ["a tab in a new part", "", "a\tb", [], ["\t"]],
    ["a letter of another alphabet in a changed word", "pаy1", "pay2", ["а"], ["a"]],
    ["another dash next to a changed number", "\u201312", "-15", ["\u2013"], ["-"]],
  ])("finds %s", (_, first, second, before, after) => {
    expect(spotsIn(first, second)).toEqual([{ first: before, second: after }])
  })

  it.each([
    ["other words", "the red fox", "a brown cat"],
    ["a word in another language", "собака", "dog"],
    ["a new sentence in another language", "", "Он сказал"],
    ["Persian words", "", "\u0645\u06CC\u200C\u0631\u0648\u0645"],
    ["emoji of several parts", "👩‍👧", "👩‍👦"],
    ["what both have", "a\u200Bb", "a\u200Bc"],
  ])("finds nothing in %s", (_, first, second) => {
    expect(spotsIn(first, second)).toEqual([])
  })
})
