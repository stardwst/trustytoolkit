import { readFileSync } from "node:fs"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { capitalize, lower, upper, type Language } from "./letters.ts"

type Line = {
  letter: string
  small: string
  initial: string
  large: string
  language: Language
  condition: string
}

const textOf = (codes: string): string =>
  codes
    .trim()
    .split(" ")
    .filter((code) => code !== "")
    .map((code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .join("")

const isLanguage = (value: string): value is Language => ["lt", "tr", "az"].includes(value)

/** Every rule of Unicode for a letter that becomes several, or that depends on its place or language. */
const lines: Line[] = readFileSync(new URL("../unicode/SpecialCasing.txt", import.meta.url), "utf8")
  .split("\n")
  .map((line) => line.replace(/#.*/, ""))
  .filter((line) => line.trim() !== "")
  .map((line) => {
    const [letter = "", small = "", initial = "", large = "", conditions = ""] = line.split(";")
    const parts = conditions.trim().split(" ")
    return {
      letter: textOf(letter),
      small: textOf(small),
      initial: textOf(initial),
      large: textOf(large),
      language: parts.find(isLanguage) ?? "other",
      condition: parts.filter((part) => !isLanguage(part)).join(" "),
    }
  })

const plain = lines.filter(({ condition }) => condition === "")

/** What stands around a letter when a condition holds, and what becomes of that. */
const places: Record<string, { change: "small" | "large"; from: string[]; to: string[] }> = {
  Final_Sigma: { change: "small", from: ["α", " β"], to: ["α", " β"] },
  After_Soft_Dotted: { change: "large", from: ["i", ""], to: ["I", ""] },
  More_Above: { change: "small", from: ["", "\u0300"], to: ["", "\u0300"] },
  After_I: { change: "small", from: ["I", ""], to: ["i", ""] },
  Not_Before_Dot: { change: "small", from: ["", "x"], to: ["", "x"] },
}

const composed = (text: string): string => text.normalize("NFC")

describe("the rules in SpecialCasing.txt", () => {
  it("are all here", () => {
    expect(plain.length).toBeGreaterThan(100)
    expect(lines.filter(({ condition }) => condition !== "")).toHaveLength(9)
  })

  it("give the small letters", () => {
    for (const { letter, small, language } of plain) {
      expect([letter, lower(letter, language)]).toEqual([letter, small])
    }
  })

  it("give the form at the start of a word", () => {
    for (const { letter, initial, language } of plain) {
      expect([letter, composed(capitalize(letter, language))]).toEqual([letter, composed(initial)])
    }
  })

  it("give the capitals, but for Greek, which loses its accents", () => {
    for (const { letter, large, language } of plain) {
      const isGreek = /\p{Script=Greek}/u.test(letter)
      const expected = isGreek
        ? large.normalize("NFD").replace(/[\u0300-\u0307\u0309-\u036F]/g, "")
        : large
      expect([letter, upper(letter, language)]).toEqual([letter, composed(expected)])
    }
  })

  context("when they depend on what is around", () => {
    it.each(lines.filter(({ condition }) => condition !== ""))(
      "follow $condition in $language",
      ({ letter, small, large, language, condition }) => {
        const place = places[condition]
        if (place === undefined) throw new Error(`Nothing is known about ${condition}.`)
        const text = place.from.join(letter)
        const made = place.change === "small" ? lower(text, language) : upper(text, language)
        expect(made).toBe(place.to.join(place.change === "small" ? small : large))
      },
    )
  })
})
