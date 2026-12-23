import { readFile } from "node:fs/promises"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { parse, type Font } from "opentype.js"

import { write } from "./letters.ts"

const load = async (path: string): Promise<Font> =>
  parse(new Uint8Array(await readFile(new URL(path, import.meta.url))).buffer)

const parts = ["latin", "latin-ext", "cyrillic", "cyrillic-ext"]

// `pnpm fonts` makes them.
const fonts = await Promise.all(parts.map((part) => load(`../fonts/caveat-${part}.woff`)))

const artOf = (text: string) => {
  const result = write(text, fonts)
  return "art" in result ? result.art : expect.fail(`Without ${result.missing.join()}`)
}

describe("handwriting", () => {
  it("has an outline for each letter, and none for a space", () => {
    expect(artOf("Ann Lee").paths).toHaveLength(6)
  })

  it.each(["Zażółć Gęślą", "José Núñez", "Đorđe Šarić", "Олена Їжак", "Jürgen Groß"])(
    "writes %s",
    (name) => {
      expect(artOf(name).box.width).toBeGreaterThan(100)
    },
  )

  it("writes a letter the same way however it is encoded", () => {
    expect(artOf("Żó".normalize("NFD"))).toEqual(artOf("Żó"))
  })

  it("ignores spaces around a name", () => {
    expect(artOf("  Ann ")).toEqual(artOf("Ann"))
  })

  context("when the font lacks letters", () => {
    it("names each once, rather than leave them out", () => {
      expect(write("山田 山 Ann", fonts)).toEqual({ missing: ["山", "田"] })
      expect(write("Ơn Thế", fonts)).toEqual({ missing: ["Ơ", "ế"] })
    })
  })
})

describe("the files of the font", () => {
  it.each(parts)("have the letters of the original in %s, with their distances", async (part) => {
    const original = await load(
      `../node_modules/@fontsource/caveat/files/caveat-${part}-500-normal.woff`,
    )
    const own = await load(`../fonts/caveat-${part}.woff`)
    const letters = Object.keys(original.tables.cmap?.glyphIndexMap ?? {}).map((code) =>
      String.fromCodePoint(Number(code)),
    )
    const looksIn = (font: Font) =>
      letters.map((letter) => {
        const glyph = font.charToGlyph(letter)
        const kerning = letters.map((next) => font.getKerningValue(glyph, font.charToGlyph(next)))
        return [letter, glyph.advanceWidth, glyph.getPath(0, 0, 100).toPathData(2), kerning.join()]
      })
    expect(letters.length).toBeGreaterThan(100)
    expect(looksIn(own)).toEqual(looksIn(original))
  })
})
