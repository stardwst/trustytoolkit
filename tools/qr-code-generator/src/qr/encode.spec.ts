import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { decode } from "../decode.fixture.ts"
import { levels, sizeOf, versions, blocksOf, type Level } from "./capacity.ts"
import { encode, limitOf, type Code } from "./encode.ts"

const codeOf = (text: string, level: Level): Code => {
  const result = encode(text, level)
  if ("tooLong" in result) throw new Error("The text is too long.")
  return result.code
}

/** The most letters that fit into a version, in one piece. */
const letters = (version: number, level: Level): number =>
  Math.floor((blocksOf(version, level).data * 8 - (version < 10 ? 12 : 20)) / 8)

const alphabet = "abcdefghijklmnopqrstuvwxyz ,;!?()"

const fill = (length: number, from = alphabet): string =>
  Array.from({ length }, (_, index) => from[(index * 7 + (index >> 4)) % from.length]).join("")

describe("encode", () => {
  for (const level of levels) {
    context(`when texts fill each of the 40 versions at level ${level}`, () => {
      it("makes codes that another program reads back, letter by letter", async () => {
        const texts = versions.map((version) => fill(letters(version, level)))
        const codes = texts.map((text) => codeOf(text, level))
        expect(codes.map(({ version, size }) => [version, size])).toEqual(
          versions.map((version) => [version, sizeOf(version)]),
        )
        expect(await Promise.all(codes.map(decode))).toEqual(
          texts.map((text, index) => ({ text, level, version: index + 1 })),
        )
      }, 60_000)

      it("takes the next version for one letter more", () => {
        const text = fill(letters(5, level) + 1)
        expect(codeOf(text, level).version).toBe(6)
      })
    })
  }

  for (const level of levels) {
    it.each([
      ["a letter", "a"],
      ["digits", "0123456789".repeat(40)],
      ["one digit too many for a group", "0001"],
      ["two digits too many", "00012"],
      ["capitals", "HTTPS://EXAMPLE.COM/A-B:C $%*+"],
      [
        "a phone number in a link",
        "https://example.com/?tel=0048123456789012345&id=ABCDEFGHIJKLMNOP",
      ],
      ["Polish", "Zażółć gęślą jaźń"],
      ["Latin letters with accents only", "é"],
      ["Greek and Cyrillic", "Γειά σου, Київ"],
      ["Arabic and Hebrew", "مرحبا שלום"],
      ["Hindi and Thai", "नमस्ते สวัสดี"],
      ["Chinese, Japanese and Korean", "你好 こんにちは 안녕하세요"],
      ["emoji", "👨‍👩‍👧‍👦 🇵🇱 👍🏽"],
      ["lines, tabs and spaces around them", " one\n\ttwo \n"],
      ["a backslash, a tilde and a yen", "\\ ~ ¥"],
    ])(`holds %s at level ${level}`, async (_, text) => {
      expect(await decode(codeOf(text, level))).toMatchObject({ text, level })
    })
  }

  context("when a link has 2,000 characters", () => {
    const start = "https://example.com/search?q="
    const link = start + fill(2000 - start.length, "abcdefghij0123456789-_%&=")

    it.each(["L", "M"] as const)("holds it whole at level %s", async (level) => {
      expect(await decode(codeOf(link, level))).toMatchObject({ text: link, level })
    })

    it.each(["Q", "H"] as const)("says that it is too long at level %s", (level) => {
      expect(encode(link, level)).toEqual({
        tooLong: { used: expect.any(Number), limit: limitOf(level) },
      })
    })
  })

  // Table 7 of the standard, for the largest code.
  it.each([
    ["L", 7089, 4296, 2953],
    ["M", 5596, 3391, 2331],
    ["Q", 3993, 2420, 1663],
    ["H", 3057, 1852, 1273],
  ] as const)(
    "holds as much as the standard says at level %s",
    (level, digits, capitals, bytes) => {
      expect(limitOf(level)).toBe(bytes)
      for (const [letter, limit] of [
        ["7", digits],
        ["A", capitals],
        ["a", bytes],
        ["é", Math.floor(bytes / 2)],
      ] as const) {
        expect(encode(letter.repeat(limit), level)).toHaveProperty("code.version", 40)
        const { tooLong } = encode(letter.repeat(limit + 1), level) as { tooLong: { used: number } }
        expect(tooLong.used).toBeGreaterThan(bytes)
      }
    },
  )

  context("when a text is far too long", () => {
    it("says how long it is", () => {
      expect(encode("a".repeat(100_000), "M")).toEqual({ tooLong: { used: 100_000, limit: 2331 } })
    })

    it.each([
      ["1", 2955],
      ["A", 4875],
      ["é", 14_180],
    ])("says so for more letters than any code holds, as %s", (letter, used) => {
      for (const level of levels) {
        expect(encode(letter.repeat(7090), level)).toEqual({
          tooLong: { used, limit: limitOf(level) },
        })
      }
    })

    it("doesn't take long for a whole book", () => {
      const start = performance.now()
      encode("The quick brown fox. ".repeat(100_000), "M")
      expect(performance.now() - start).toBeLessThan(500)
    })
  })
})
