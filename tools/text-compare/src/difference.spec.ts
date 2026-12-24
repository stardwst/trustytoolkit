import { describe, expect, it } from "@trustytoolkit/utils/test"

import { dice } from "./dice.fixture.ts"
import { compare } from "./difference.ts"
import { finish } from "./work.ts"

/** The number of entries with a counterpart, found the slow and simple way. */
const commonOf = (first: Int32Array, second: Int32Array): number => {
  let row = new Int32Array(second.length + 1)
  for (const kind of first) {
    const last = row
    row = new Int32Array(second.length + 1)
    second.forEach((other, index) => {
      row[index + 1] =
        kind === other ? (last[index] ?? 0) + 1 : Math.max(last[index + 1] ?? 0, row[index] ?? 0)
    })
  }
  return row.at(-1) ?? 0
}

const kept = (all: Int32Array, changed: Uint8Array) =>
  all.filter((_, index) => changed[index] === 0)

const check = (first: Int32Array, second: Int32Array) => {
  const { removed, added } = finish(compare(first, second))
  const common = kept(first, removed)
  expect(kept(second, added)).toEqual(common)
  return common.length
}

describe("compare", () => {
  it.each([
    ["nothing at all", [], []],
    ["nothing before", [], [1, 2]],
    ["nothing after", [1, 2], []],
    ["the same", [1, 2, 3], [1, 2, 3]],
    ["nothing in common", [1, 2], [3, 4]],
    ["another order", [1, 2, 3, 4], [4, 3, 2, 1]],
  ])("takes %s", (_, first, second) => {
    const [before, after] = [Int32Array.from(first), Int32Array.from(second)]
    expect(check(before, after)).toBe(commonOf(before, after))
  })

  it("changes as little as possible", () => {
    for (let seed = 1; seed <= 1500; seed += 1) {
      const roll = dice(seed)
      const kinds = 1 + roll(12)
      const list = () => Int32Array.from({ length: roll(40) }, () => roll(kinds))
      const [before, after] = [list(), list()]
      expect(check(before, after)).toBe(commonOf(before, after))
    }
  })

  it.each([
    ["few kinds of lines", 3],
    ["some kinds", 60],
    ["lines that are there once or twice", 1500],
  ])("changes as little as possible in long texts with %s", (_, kinds) => {
    const roll = dice(kinds)
    const list = (length: number) => Int32Array.from({ length }, () => roll(kinds))
    const [before, after] = [list(2100), list(1900)]
    expect(check(before, after)).toBe(commonOf(before, after))
  })
})
