import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { generate, limits, units, write, type Settings, type Unit } from "./generate.ts"
import { classic, words } from "./latin.ts"

const usual: Settings = { unit: "paragraphs", count: 3, classic: true }

const text = (unit: Unit, count: number, startsClassic = true) =>
  write(generate({ unit, count, classic: startsClassic }), false)

const sizes: Record<Unit, (made: string) => number> = {
  paragraphs: (made) => made.split("\n\n").length,
  sentences: (made) => made.match(/\./g)?.length ?? 0,
  words: (made) => made.match(/[a-z]+/gi)?.length ?? 0,
  bytes: (made) => new TextEncoder().encode(made).length,
}

describe("generate", () => {
  for (const unit of units) {
    it(`makes exactly as many ${unit} as asked`, () => {
      const counts = Array.from({ length: Math.min(300, limits[unit]) }, (_, index) => index + 1)
      for (const count of [...counts, limits[unit]]) {
        expect(sizes[unit](text(unit, count))).toBe(count)
        expect(sizes[unit](text(unit, count, false))).toBe(count)
      }
    })
  }

  it("starts with the classic passage, or without it", () => {
    expect(generate(usual)[0]).toBe(classic.join(" "))
    expect(text("words", 5)).toBe("Lorem ipsum dolor sit amet.")
    expect(text("bytes", 11)).toBe("Lorem ipsu.")
    expect(text("paragraphs", 100, false)).not.toContain("Lorem ipsum dolor")
  })

  it("makes the same again, and more of it starts like less", () => {
    expect(generate(usual)).toEqual(generate(usual))
    expect(text("paragraphs", 20).startsWith(text("paragraphs", 19))).toBe(true)
    expect(text("sentences", 50).startsWith(text("sentences", 49))).toBe(true)
    expect(text("words", 500).startsWith(text("words", 400).slice(0, -1))).toBe(true)
  })

  it("looks like sentences", () => {
    for (const paragraph of generate({ ...usual, count: 100, classic: false })) {
      const sentences = paragraph.split(/(?<=\.) /)
      expect(sentences.length).toBeGreaterThanOrEqual(4)
      expect(sentences.length).toBeLessThanOrEqual(7)
      for (const sentence of sentences) {
        expect(sentence).toMatch(/^[A-Z][a-z]*(?:,? [a-z]+){4,13}\.$/)
        const own = sentence.toLowerCase().match(/[a-z]+/g) ?? []
        expect(own.every((word) => words.includes(word))).toBe(true)
        expect(own.some((word, index) => word === own[index + 1])).toBe(false)
      }
    }
  })

  context("when bytes run out inside of a word, or after one", () => {
    it("still ends with a letter and a period", () => {
      for (let count = 2; count < 3000; count += 1) {
        expect(text("bytes", count, false)).toMatch(/[a-z]\.$/i)
      }
    })
  })
})

describe("latin", () => {
  it("has each word once, in plain letters", () => {
    expect(new Set(words).size).toBe(words.length)
    expect(words.every((word) => /^[a-z]+$/.test(word))).toBe(true)
  })
})

describe("write", () => {
  it("puts an empty line between paragraphs, or tags around them", () => {
    expect(write(["A.", "B."], false)).toBe("A.\n\nB.")
    expect(write(["A.", "B."], true)).toBe("<p>A.</p>\n<p>B.</p>")
  })
})
