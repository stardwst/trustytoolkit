import { readFile } from "node:fs/promises"

import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"
import { parse } from "opentype.js"

import { write, type LoadFont } from "./letters.ts"

const load =
  (part: string): LoadFont =>
  async () => {
    const path = `../node_modules/@fontsource/caveat/files/caveat-${part}-500-normal.woff`
    return parse(new Uint8Array(await readFile(new URL(path, import.meta.url))).buffer)
  }

const fonts = ["latin", "latin-ext", "cyrillic", "cyrillic-ext"].map(load)

const artOf = async (text: string) => {
  const result = await write(text, fonts)
  return "art" in result ? result.art : expect.fail(`Without ${result.missing.join()}`)
}

describe("handwriting", () => {
  it("has an outline for each letter, and none for a space", async () => {
    expect((await artOf("Ann Lee")).paths).toHaveLength(6)
  })

  it.each(["Zażółć Gęślą", "José Núñez", "Đorđe Šarić", "Олена Їжак", "Jürgen Groß"])(
    "writes %s",
    async (name) => {
      expect((await artOf(name)).box.width).toBeGreaterThan(100)
    },
  )

  it("writes a letter the same way however it is encoded", async () => {
    expect(await artOf("Żó".normalize("NFD"))).toEqual(await artOf("Żó"))
  })

  it("ignores spaces around a name", async () => {
    expect(await artOf("  Ann ")).toEqual(await artOf("Ann"))
  })

  context("when the first part of the font has every letter", () => {
    it("doesn't load the others", async () => {
      const other = vi.fn<LoadFont>()
      await write("Ann", [load("latin"), other])
      expect(other).not.toHaveBeenCalled()
    })
  })

  context("when the font lacks letters", () => {
    it("names each once, rather than leave them out", async () => {
      expect(await write("山田 山 Ann", fonts)).toEqual({ missing: ["山", "田"] })
    })
  })
})
