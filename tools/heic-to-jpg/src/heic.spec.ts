import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import { rowsOf } from "@trustytoolkit/image/converter/picture"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { decodeHeic, isHeic, startLibheif } from "./heic.ts"

const wasm = createRequire(import.meta.url).resolve("libheif-js/libheif-wasm/libheif.wasm")
const libheif = await startLibheif(await readFile(wasm))

const fixture = async (name: string): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await readFile(new URL(`../fixtures/${name}`, import.meta.url)))

const arrow = await fixture("arrow.heic")

const darkOf = (row: Uint8ClampedArray): number =>
  row.filter((value, index) => index % 4 === 0 && value < 80).length

/** What is known of each picture, and how many dark pixels some of its rows have. */
const decoded = async (bytes: Uint8Array<ArrayBuffer>, ...rows: number[]) => {
  const pictures: {
    size: [number, number]
    hdr: boolean
    offColors: boolean
    profile: string
    details: string
    dark: number[]
  }[] = []
  // Letters may take up two bytes, of which one is zero.
  const textOf = (data?: Uint8Array) => new TextDecoder("latin1").decode(data).replaceAll("\0", "")
  await decodeHeic(libheif, bytes, async (picture) => {
    const { width, height, hdr, offColors, profile, details } = picture
    pictures.push({
      size: [width, height],
      hdr,
      offColors,
      profile: textOf(profile),
      details: textOf(details),
      dark: rows.map((row) => darkOf(rowsOf(picture, row, 1))),
    })
  })
  return pictures
}

const ftyp = (...brands: string[]): Uint8Array =>
  new TextEncoder().encode(
    `\0\0\0${String.fromCharCode(12 + 4 * brands.length)}ftyp${brands[0]}\0\0\0\0${brands.slice(1).join("")}`,
  )

describe("decoding a HEIC", () => {
  context("when it is a photo from an iPhone that was held upright", () => {
    it("turns the photo once", async () => {
      // Upright, the tip of the arrow is a single stroke, and its foot a long line further down.
      const [photo] = await decoded(arrow, 450, 2850)
      expect(photo).toMatchObject({ size: [3024, 4032], hdr: false })
      const [tip = 0, foot = 0] = photo?.dark ?? []
      expect(tip).toBeGreaterThan(0)
      expect(foot).toBeGreaterThan(tip * 2)
    })

    it("knows its colors and its details", async () => {
      const [photo] = await decoded(arrow)
      expect(photo?.profile).toContain("Display P3")
      expect(photo?.details).toContain("iPhone 8 Plus")
    })
  })

  context("when it states its colors as numbers and has no profile", () => {
    /** The sample, saying other numbers: primaries, curve and matrix, two bytes each. */
    const stating = async (...numbers: number[]) => {
      const bytes = await fixture("display-p3.heic")
      const at = Buffer.from(bytes).indexOf("colrnclx") + 8
      bytes.set(
        numbers.flatMap((number) => [number >> 8, number & 0xff]),
        at,
      )
      return bytes
    }

    it("comes with a profile that says the same", async () => {
      const [photo] = await decoded(await fixture("display-p3.heic"))
      expect(photo).toMatchObject({ offColors: false })
      expect(photo?.profile).toContain("Colors of the photo")
    })

    it("says when they can't be carried over", async () => {
      // A logarithmic curve, and a number that stands for nothing.
      const [logarithmic] = await decoded(await stating(12, 9, 6))
      expect(logarithmic).toMatchObject({ offColors: true, profile: "" })
      const [unheard] = await decoded(await stating(21, 13, 6))
      expect(unheard).toMatchObject({ offColors: true, profile: "" })
    })
  })

  context("when it holds several pictures", () => {
    it("gives all of them, the main one first", async () => {
      const pictures = await decoded(await fixture("several.heic"))
      expect(pictures.map(({ size }) => size)).toEqual([
        [64, 64],
        [64, 64],
        [96, 64],
      ])
      // Only the first in the file, which isn't the main one, has a color profile.
      expect(pictures.map(({ profile }) => profile !== "")).toEqual([false, true, false])
    })
  })

  context("when it is a JPG with the wrong name", () => {
    it("says so", async () => {
      await expect(decoded(Uint8Array.of(0xff, 0xd8, 0xff))).rejects.toMatchObject({
        problem: "already",
      })
    })
  })

  context("when it is something else", () => {
    it("says so", async () => {
      await expect(decoded(new Uint8Array(100))).rejects.toMatchObject({ problem: "format" })
      await expect(decoded(new Uint8Array())).rejects.toMatchObject({ problem: "format" })
    })
  })

  context("when a part of it is missing", () => {
    it("calls it damaged, and can go on with the next", async () => {
      await expect(decoded(arrow.slice(0, 5000))).rejects.toMatchObject({ problem: "damaged" })
      await expect(decoded(arrow.slice(0, 400_000))).rejects.toMatchObject({ problem: "damaged" })
      expect(await decoded(arrow)).toHaveLength(1)
    })
  })
})

describe("telling a HEIC by its brands", () => {
  it("takes photos from phones and cameras", () => {
    expect(isHeic(ftyp("heic", "mif1"))).toBe(true)
    expect(isHeic(ftyp("mif1", "heix"))).toBe(true)
    expect(isHeic(ftyp("mif1"))).toBe(true)
  })

  it("turns away AVIF and video", () => {
    expect(isHeic(ftyp("avif", "mif1", "miaf"))).toBe(false)
    expect(isHeic(ftyp("mif1", "avif"))).toBe(false)
    expect(isHeic(ftyp("qt  "))).toBe(false)
  })
})
