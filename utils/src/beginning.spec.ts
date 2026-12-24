import { beginningOf } from "./beginning.ts"
import { describe, expect, it } from "./test.ts"

describe("beginningOf", () => {
  it("is all of a short text", () => {
    expect(beginningOf([])).toBe("")
    expect(beginningOf(["a\n", "b\n"])).toBe("a\nb\n")
  })

  it("ends with a line, after so many lines or letters", () => {
    expect(beginningOf(["a\n".repeat(6000)]).split("\n")).toHaveLength(5000)
    expect(beginningOf([`${"a".repeat(999)}\n`.repeat(300)])).toHaveLength(199_999)
  })

  it("cuts a very long line, but no character", () => {
    expect(beginningOf(["a".repeat(300_000)])).toHaveLength(200_000)
    expect(beginningOf([`a${"😀".repeat(150_000)}`])).toHaveLength(199_999)
  })
})
