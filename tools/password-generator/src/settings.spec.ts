import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { pick } from "./random.ts"
import { make, numberIn, usual } from "./settings.ts"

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

describe("make", () => {
  it("makes a password without waiting for the words", () => {
    const secret = make(usual, undefined, pick)
    expect(secret?.text).toHaveLength(20)
    expect(secret?.bits).toBeCloseTo(124.5, 0)
  })

  it("makes a passphrase from the words", () => {
    const secret = make({ ...usual, mode: "passphrase", separator: "space" }, words, pick)
    expect(secret?.text.split(" ")).toHaveLength(6)
    expect(secret?.bits).toBe(12)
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
