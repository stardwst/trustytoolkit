import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { pick } from "./random.ts"
import { bitsOf, make, numberIn, usual } from "./settings.ts"

const words = ["one", "two", "three", "four"]

describe("numberIn", () => {
  it.each([
    ["4", 4],
    [" 128 ", 128],
    ["3", undefined],
    ["129", undefined],
    ["", undefined],
    ["12.5", undefined],
    ["1e1", undefined],
    ["-20", undefined],
  ])("takes %j as %s", (length, number) => {
    expect(numberIn({ ...usual, length }, "length")).toBe(number)
  })
})

describe("bitsOf", () => {
  it("knows how strong a password will be before there is one", () => {
    expect(bitsOf(usual, undefined)).toBeCloseTo(124.5, 0)
  })

  it("needs the words for a passphrase", () => {
    const settings = { ...usual, mode: "passphrase" } as const
    expect(bitsOf(settings, undefined)).toBeUndefined()
    expect(bitsOf(settings, words)).toBe(12)
  })

  it("knows nothing about settings that allow no password", () => {
    expect(bitsOf({ ...usual, kinds: [] }, undefined)).toBeUndefined()
  })
})

describe("make", () => {
  it("makes a password without waiting for the words", () => {
    const secret = make(usual, undefined, pick)
    expect(secret?.text).toHaveLength(20)
  })

  it("makes a passphrase from the words", () => {
    const secret = make({ ...usual, mode: "passphrase", separator: "space" }, words, pick)
    expect(secret?.text.split(" ")).toHaveLength(6)
  })

  context("when something is missing", () => {
    it.each([
      [{ ...usual, length: "3" }, words],
      [{ ...usual, kinds: [] }, words],
      [{ ...usual, mode: "passphrase", count: "2" } as const, words],
      [{ ...usual, mode: "passphrase" } as const, undefined],
    ])("makes none", (settings, list) => {
      expect(make(settings, list, pick)).toBeUndefined()
    })
  })
})
