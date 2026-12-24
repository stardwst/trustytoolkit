import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { change, pagesOf, parse, rangesOf, write } from "./ranges.ts"

const read = (text: string, count = 12) => {
  const parsed = parse(text, count)
  return "ranges" in parsed ? write(parsed.ranges) : parsed.problem
}

describe("typed page numbers", () => {
  it.each([
    ["1-3, 7", "1-3, 7"],
    ["7 1-3", "7, 1-3"],
    ["1 - 3;7", "1-3, 7"],
    ["1–3", "1-3"],
    ["１-３、７", "1-3, 7"],
    ["1-3, 4-6", "1-3, 4-6"],
    ["3-1", "1-3"],
    ["", ""],
  ])("reads %j as %j", (text, expected) => {
    expect(read(text)).toBe(expected)
  })

  context("when one end of a range is missing", () => {
    it("goes on to the end of the document", () => {
      expect(read("5-")).toBe("5-12")
      expect(read("-3")).toBe("1-3")
    })
  })

  context("when a person is still typing", () => {
    it("has no complaints", () => {
      expect(["1", "1-", "1-3", "1-3,", "1-3, "].map((text) => read(text))).toEqual([
        "1",
        "1-12",
        "1-3",
        "1-3",
        "1-3",
      ])
    })
  })

  context("when something isn't a page number", () => {
    it("says so", () => {
      expect(["a", "1-2-3", "-", "1.5"].map((text) => read(text))).toEqual(
        Array.from({ length: 4 }, () => "unclear"),
      )
    })
  })

  context("when the document has no such page", () => {
    it("says so", () => {
      expect(["0", "13", "10-13", "99999999999999999999"].map((text) => read(text))).toEqual(
        Array.from({ length: 4 }, () => "outside"),
      )
    })
  })
})

describe("choosing pages", () => {
  const ranges = (text: string) => {
    const parsed = parse(text, 99)
    return "ranges" in parsed ? parsed.ranges : []
  }
  const page = (number: number) => ({ from: number, to: number })

  it("joins a page to the ranges it touches", () => {
    expect(write(change(ranges("1-3, 5-7"), page(4), true))).toBe("1-7")
    expect(write(change(ranges("1-3"), page(9), true))).toBe("1-3, 9")
  })

  it("leaves ranges apart that were typed that way", () => {
    expect(write(change(ranges("1-3, 4-6"), page(9), true))).toBe("1-3, 4-6, 9")
  })

  it("takes pages out of the middle of a range", () => {
    expect(write(change(ranges("1-9"), { from: 4, to: 6 }, false))).toBe("1-3, 7-9")
    expect(write(change(ranges("4"), page(4), false))).toBe("")
  })

  it("joins only pages that follow each other as they are listed", () => {
    expect(write(rangesOf([1, 2, 3, 7, 6, 5, 9]))).toBe("1-3, 7, 6, 5, 9")
    expect(rangesOf([])).toEqual([])
  })

  it("counts a page once that is in two ranges", () => {
    expect([...pagesOf(ranges("1-3, 2-4"))]).toEqual([1, 2, 3, 4])
  })
})
