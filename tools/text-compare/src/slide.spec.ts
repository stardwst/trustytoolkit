import { describe, expect, it } from "@trustytoolkit/utils/test"

import { changesIn } from "./changes.ts"
import { dice } from "./dice.fixture.ts"
import { compare } from "./difference.ts"
import { blocksOf } from "./hunks.ts"
import { finish } from "./work.ts"

const blocks = (first: string, second: string) =>
  blocksOf(finish(changesIn([...first], [...second]))).map(
    ({ from, to, start, end }) => [first.slice(from, to), second.slice(start, end)] as const,
  )

describe("slide", () => {
  it.each([
    ["keeps an added entry in one piece", "/a\n/c\n", "/a\n/b\n/c\n", [["", "/b\n"]]],
    ["joins what was removed with what was added in its place", "a--b", "a-xb", [["-", "x"]]],
    ["joins groups that can meet", "abcabd", "abd", [["cab", ""]]],
    ["leaves nothing to do", "abc", "abc", []],
  ])("%s", (_, first, second, expected) => {
    expect(blocks(first, second)).toEqual(expected)
  })

  it("keeps the number of changes, and what the sides have in common", () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const roll = dice(seed)
      const list = () => Array.from({ length: roll(30) }, () => "ab{}"[roll(4)] ?? "")
      const [first, second] = [list(), list()]
      const { removed, added } = finish(changesIn(first, second))
      const kept = first.filter((_, index) => removed[index] === 0)
      expect(second.filter((_, index) => added[index] === 0)).toEqual(kept)
      const codes = (all: string[]) => Int32Array.from(all, (sign) => sign.charCodeAt(0))
      const least = finish(compare(codes(first), codes(second))).removed
      expect(first.length - kept.length).toBe(least.reduce((sum, one) => sum + one, 0))
    }
  })
})
