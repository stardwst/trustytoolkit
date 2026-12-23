import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import subsetFont from "subset-font"
import { afterEach, beforeEach } from "vitest"

import { context, describe, expect, it } from "../test.mts"
import { makeFonts, makeHandwriting } from "./make.mts"

let folder = ""

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "fonts-"))
})

afterEach(() => rm(folder, { recursive: true }))

const made = (name: string) => readFile(join(folder, name))

/** Fixes an axis of a font, which fails if it has none by that name. */
const fix = (font: Buffer, axis: string, value: number) =>
  subsetFont(font, undefined, {
    keepAllGlyphs: true,
    variationAxes: { [axis]: value },
    targetFormat: "woff2",
  })

describe("makeFonts", () => {
  context("when the site is in English, Ukrainian, Arabic and Hindi", () => {
    it("makes one file for each script", async () => {
      await makeFonts(["en", "uk", "ar", "hi"], folder)
      expect((await readdir(folder)).toSorted()).toEqual([
        "google-sans-arabic.woff2",
        "google-sans-cyrillic.woff2",
        "google-sans-devanagari.woff2",
        "google-sans-latin.woff2",
      ])
    })
  })

  context("when a language is gone", () => {
    it("removes its files", async () => {
      await writeFile(join(folder, "google-sans-greek.woff2"), "")
      await makeFonts(["en"], folder)
      expect(await readdir(folder)).toEqual(["google-sans-latin.woff2"])
    })
  })

  it("keeps every weight, and one optical size", async () => {
    await makeFonts(["en"], folder)
    const font = await made("google-sans-latin.woff2")
    expect(font.subarray(0, 4).toString()).toBe("wOF2")
    await expect(fix(font, "wght", 650)).resolves.toBeInstanceOf(Buffer)
    await expect(fix(font, "opsz", 17)).rejects.toThrow("pinning opsz")
  })

  it("makes the same file every time", async () => {
    await makeFonts(["en"], folder)
    const first = await made("google-sans-latin.woff2")
    await makeFonts(["en"], folder)
    expect(first.equals(await made("google-sans-latin.woff2"))).toBe(true)
  })
})

describe("makeHandwriting", () => {
  it("makes one small file for each part", async () => {
    await makeHandwriting(folder)
    const names = await readdir(folder)
    expect(names.toSorted()).toEqual([
      "caveat-cyrillic-ext.woff",
      "caveat-cyrillic.woff",
      "caveat-latin-ext.woff",
      "caveat-latin.woff",
    ])
    const sizes = await Promise.all(names.map(async (name) => (await made(name)).length))
    expect(sizes.reduce((sum, size) => sum + size)).toBeLessThan(115_000)
  })
})
