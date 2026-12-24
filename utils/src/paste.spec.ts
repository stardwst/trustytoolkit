import { describe, expect, it } from "@trustytoolkit/utils/test"

import { isLong, joinedWith } from "./paste.ts"

describe("isLong", () => {
  it.each([
    ["a million letters", "a".repeat(1_000_000), false],
    ["one more", "a".repeat(1_000_001), true],
    ["10,000 lines", "a\n".repeat(9999), false],
    ["one more", "a\n".repeat(10_000), true],
    ["10,001 lines from Windows", "a\r\n".repeat(10_000), true],
    ["nothing", "", false],
  ])("knows %s", (_, text, long) => {
    expect(isLong(text)).toBe(long)
  })

  it("takes fewer lines for a page with several text areas", () => {
    expect(isLong("a\n".repeat(4999), 5000)).toBe(false)
    expect(isLong("a\n".repeat(5000), 5000)).toBe(true)
  })
})

describe("joinedWith", () => {
  it("has what is around the paste, but not what it replaces", () => {
    const area = { value: "[1, 2, 3]", selectionStart: 4, selectionEnd: 5 }
    expect(joinedWith(area, "null")).toBe("[1, null, 3]")
  })

  it("leaves out space alone", () => {
    expect(joinedWith({ value: " \n", selectionStart: 2, selectionEnd: 2 }, "[]")).toBe("[]")
  })
})
