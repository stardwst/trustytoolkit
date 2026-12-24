import { describe, expect, it } from "@trustytoolkit/utils/test"

import list from "../words/eff_large_wordlist.txt?raw"
import {
  makePassphrase,
  passphraseBits,
  separators,
  type PassphraseSettings,
} from "./passphrase.ts"
import { pick } from "./random.ts"
import { wordsIn } from "./words.ts"

const words = wordsIn(list)

const usual: PassphraseSettings = { count: 6, separator: "period", capitals: false, digit: false }

describe("wordsIn", () => {
  it("finds the 7,776 of the list, each there once", () => {
    expect(new Set(words).size).toBe(7776)
    expect([words[0], words.at(-1)]).toEqual(["abacus", "zoom"])
    expect(words.every((word) => /^[a-z]+(?:-[a-z]+)?$/.test(word))).toBe(true)
  })

  it("has none with a hyphen whose parts are both words too", () => {
    const known = new Set(words)
    const split = words.filter((word) => word.includes("-")).map((word) => word.split("-"))
    expect(split).toHaveLength(4)
    for (const parts of split) expect(parts.every((part) => known.has(part))).toBe(false)
  })
})

describe("makePassphrase", () => {
  it("joins as many words as asked", () => {
    const parts = makePassphrase(usual, words, pick).split(separators.period)
    expect(parts).toHaveLength(6)
    expect(parts.every((word) => words.includes(word))).toBe(true)
  })

  it("picks from the whole list, the last word too", () => {
    const counts: number[] = []
    const last = (count: number) => {
      counts.push(count)
      return count - 1
    }
    expect(makePassphrase({ ...usual, count: 3 }, words, last)).toBe("zoom.zoom.zoom")
    expect(counts).toEqual([7776, 7776, 7776])
  })

  it("can start words with a capital and end one with a digit", () => {
    const settings = { ...usual, separator: "space", capitals: true, digit: true } as const
    for (let index = 0; index < 100; index += 1) {
      const parts = makePassphrase(settings, words, pick).split(" ")
      expect(parts.every((word) => /^[A-Z][a-z-]+\d?$/.test(word))).toBe(true)
      expect(parts.filter((word) => /\d$/.test(word))).toHaveLength(1)
    }
  })
})

describe("passphraseBits", () => {
  it("counts the words, and a digit with its place", () => {
    expect(passphraseBits(usual, words)).toBeCloseTo(77.55, 2)
    expect(passphraseBits({ ...usual, digit: true }, words)).toBeCloseTo(77.55 + Math.log2(60), 2)
    expect(passphraseBits({ ...usual, capitals: true }, words)).toBe(passphraseBits(usual, words))
  })
})
