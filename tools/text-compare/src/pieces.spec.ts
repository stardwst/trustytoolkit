import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { chunksOf, gapAfter, gapBefore } from "./chunks.ts"
import { piecesOf } from "./pieces.ts"
import { finish } from "./work.ts"

const vocabulary = "order total customer invoice price tax city street name email".split(" ")

/** The same numbers each time. */
const dice = (seed: number) => {
  let state = seed
  return (sides: number): number => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0
    return (state >>> 8) % sides
  }
}

const sentence = (length: number, seed: number): string[] => {
  const roll = dice(seed)
  return Array.from({ length }, () => `${vocabulary[roll(vocabulary.length)]}${roll(1000)}`)
}

const compare = (first: string, second: string) => {
  const pieces = finish(piecesOf(first, second))
  // Whatever it finds, it has to be all of both texts, and only equal where they are.
  expect(pieces.map((piece) => piece.first).join("")).toBe(first)
  expect(pieces.map((piece) => piece.second).join("")).toBe(second)
  expect(pieces.every((piece) => !piece.isSame || piece.first === piece.second)).toBe(true)
  return pieces.filter(({ isSame }) => !isSame)
}

describe("piecesOf", () => {
  it.each([
    [40, 3],
    [600, 60],
    [5000, 1],
    [5000, 40],
    [60_000, 3],
    [60_000, 500],
  ])("finds each change in a line of %d words with %d changes", (length, count) => {
    const before = sentence(length, count)
    const step = Math.floor(length / count)
    const after = before.map((word, at) =>
      at % step === 1 && at < count * step ? "CHANGED" : word,
    )
    const changes = compare(before.join(" "), after.join(" "))
    expect(changes).toHaveLength(count)
    expect(changes.every(({ second }) => second === "CHANGED")).toBe(true)
  })

  it("finds the text again after a long insertion", () => {
    const before = sentence(30_000, 1)
    const inserted = sentence(30_000, 2)
    const after = [...before.slice(0, 15_000), ...inserted, ...before.slice(15_000)]
    const changes = compare(before.join(" "), after.join(" "))
    expect(changes.map(({ first }) => first).join("")).toHaveLength(0)
    expect(changes.map(({ second }) => second).join("")).toHaveLength(inserted.join(" ").length + 1)
  })

  it("marks little of a long text without spaces", () => {
    const code = sentence(3000, 4).join("")
    const changes = compare(
      code,
      `${code.slice(0, 900)}XY${code.slice(900, 9000)}Z${code.slice(9001)}`,
    )
    expect(changes).toEqual([
      { first: "", second: "XY", isSame: false },
      { first: code[9000], second: "Z", isSame: false },
    ])
  })

  it("is quick when every fifth of 50,000 words differs", () => {
    const before = sentence(50_000, 5)
    const after = before.map((word, at) => (at % 5 === 0 ? `${word}x` : word))
    const started = performance.now()
    expect(compare(before.join(" "), after.join(" ")).length).toBeGreaterThan(9900)
    expect(performance.now() - started).toBeLessThan(4000)
  })

  it("holds for any two texts", () => {
    const signs = ["a", "b", " ", "\u200B", "é", "e\u0301", "👩‍👧", "👩‍👦", "🇵🇱", "\uD83D", "-", "ab"]
    const roll = dice(9)
    for (let round = 0; round < 3000; round += 1) {
      const text = () => Array.from({ length: roll(12) }, () => signs[roll(signs.length)]).join("")
      const [first, second] = [text(), text()]
      expect(compare(first, second).length === 0).toBe(first === second)
    }
  })
})

describe("chunksOf", () => {
  it("keeps all of a text, and cuts in the same places after a change", () => {
    const text = sentence(5000, 7).join(" ")
    const [before, after] = [chunksOf(text, 256, true), chunksOf(`new ${text}`, 256, true)]
    expect(before.join("")).toBe(text)
    expect(before.length).toBeGreaterThan(60)
    const known = new Set(after)
    expect(before.filter((chunk) => !known.has(chunk)).length).toBeLessThan(3)
  })

  it("cuts a text that is the same all over", () => {
    expect(Math.max(...chunksOf("a".repeat(10_000), 16).map(({ length }) => length))).toBeLessThan(
      200,
    )
  })
})

describe("gapBefore and gapAfter", () => {
  context("when a place is inside of a character", () => {
    it.each([
      ["an emoji", "a😀b", 2, 1, 3],
      ["a family", "a👩‍👧b", 4, 1, 6],
      ["a flag", "🇵🇱🇩🇪", 6, 4, 8],
      ["a letter with an accent", "e\u0301", 1, 0, 2],
    ])("goes around %s", (_, text, at, before, after) => {
      expect(gapBefore(text, at)).toBe(before)
      expect(gapAfter(text, at)).toBe(after)
    })
  })

  it("stays between two characters, and inside of the text", () => {
    expect([gapBefore("abc", 1), gapAfter("abc", 1)]).toEqual([1, 1])
    expect([gapBefore("abc", -5), gapAfter("abc", 9)]).toEqual([0, 3])
  })
})
