import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { profileFor } from "../color.ts"
import { deflate, long, png, type Part } from "./fixtures.ts"
import type { Picture } from "./picture.ts"
import { isWholePng, readPng } from "./png.ts"

const letters = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0))

/** Two pixels in a row, as they are before they are deflated. */
const row = [0, 230, 40, 40, 64, 64, 64]

const bytesOf = async (picture: Picture | undefined) =>
  picture && new Uint8Array(await picture.data.arrayBuffer())

const rowsOf = async (picture: Picture | undefined) => {
  if (picture === undefined) return undefined
  const stream = picture.data.stream().pipeThrough(new DecompressionStream("deflate"))
  return [...new Uint8Array(await new Response(stream).arrayBuffer())]
}

describe("readPng", () => {
  it("joins the compressed pixels without touching them", async () => {
    const data = await deflate(row)
    const picture = await readPng(png({}, [], data.subarray(0, 5), data.subarray(5)))
    expect(picture).toMatchObject({
      width: 2,
      height: 1,
      bits: 8,
      color: { space: "rgb" },
      encoding: "rows",
    })
    expect(await bytesOf(picture)).toEqual(data)
  })

  it("takes gray and a palette, however few bits they use", async () => {
    const gray = await readPng(png({ type: 0, bits: 16 }, [], await deflate([0, 1, 2, 3, 4])))
    expect(gray).toMatchObject({ bits: 16, color: { space: "gray" } })
    const palette = [255, 0, 0, 0, 0, 255]
    const listed = png({ type: 3, bits: 1 }, [["PLTE", palette]], await deflate([0, 0x40]))
    expect(await readPng(listed)).toMatchObject({
      bits: 1,
      color: { space: "palette", palette: new Uint8Array(palette) },
    })
  })

  context("when it says which way up it is", () => {
    // A TIFF file with one entry: orientation 6, a quarter turn.
    const exif = [
      73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    ]
    const turned = async (note: number[]) =>
      (await readPng(png({}, [["eXIf", note]], await deflate(row))))?.orientation

    it("keeps that with the pixels", async () => {
      expect(await turned(exif)).toBe(6)
      expect((await readPng(png({}, [], await deflate(row))))?.orientation).toBe(1)
    })

    it("reads it where a program wrote it as in a JPG", async () => {
      expect(await turned([...letters("Exif\0\0"), ...exif])).toBe(6)
    })

    it("takes one that is cut off for upright", async () => {
      expect(await turned(exif.slice(0, 9))).toBe(1)
    })

    it("turns the pixels themselves where it writes them anew", async () => {
      const rows = await deflate([0, 1, 2, 3, 255, 4, 5, 6, 255])
      const picture = await readPng(png({ type: 6 }, [["eXIf", exif]], rows))
      expect(picture).toMatchObject({ width: 1, height: 2, orientation: 1 })
    })
  })

  context("when it has a color profile", () => {
    const withProfile = async (profile: Iterable<number>) =>
      png({}, [["iCCP", [...letters("P3\0"), 0, ...profile]]], await deflate(row))

    it("passes it on", async () => {
      const profile = profileFor(12, 13, 0)
      if (profile === undefined || profile === "unknown") throw new Error("There is no profile.")
      const { color } = (await readPng(await withProfile(await deflate(profile)))) ?? {}
      expect(color).toEqual({ space: "rgb", profile: { data: profile, deflated: false } })
    })

    it("does without one that is broken or for other images", async () => {
      const gray = [...Array(16).fill(0), ...letters("GRAY"), ...Array(200).fill(7)]
      const wrong = await withProfile(await deflate(gray))
      expect((await readPng(wrong))?.color).toEqual({ space: "rgb" })
      expect((await readPng(await withProfile([1, 2, 3])))?.color).toEqual({ space: "rgb" })
    })
  })

  context("when a PDF can't hold it as it is", () => {
    it("lays see-through pixels on white", async () => {
      const rows = await deflate([0, 1, 2, 3, 0, 64, 64, 64, 255])
      const picture = await readPng(png({ type: 6 }, [], rows))
      // The first number says that each row is stored as its difference from the one above.
      expect(await rowsOf(picture)).toEqual([2, 255, 255, 255, 64, 64, 64])
    })

    it("leaves out what follows the last pixel", async () => {
      const secret = letters("where I live")
      const hidden = [await deflate([...row, ...secret]), [...(await deflate(row)), ...secret]]
      for (const data of hidden) {
        // oxlint-disable-next-line no-await-in-loop
        const rows = await rowsOf(await readPng(png({}, [], data)))
        expect(rows).toEqual([2, ...row.slice(1)])
      }
    })

    it("takes the still picture of an animation", async () => {
      const parts: Part[] = [["acTL", long(1, 0)]]
      expect(await readPng(png({}, parts, await deflate(row)))).toMatchObject({ width: 2 })
    })
  })

  context("when it is damaged", () => {
    it("refuses it, though its data would only be copied", async () => {
      const data = await deflate(row)
      const flipped = png({}, [], data)
      flipped[45] = (flipped[45] ?? 0) ^ 1
      const damaged = [
        flipped,
        png({}, [], data.subarray(0, 6)),
        png({}, [], await deflate(row.slice(0, 5))),
        png({}, [], await deflate([9, ...row.slice(1)])),
        png({ type: 3 }, [["PLTE", [1, 2, 3]]], await deflate([0, 0, 1])),
      ]
      for (const bytes of damaged) {
        // oxlint-disable-next-line no-await-in-loop
        await expect(readPng(bytes)).rejects.toMatchObject({ problem: "damaged" })
      }
    })
  })
})

describe("isWholePng", () => {
  const whole = png({}, [], [1, 2, 3])

  it("looks for the end of the image", () => {
    expect(isWholePng(whole)).toBe(true)
    expect(isWholePng(new Uint8Array([...whole, 1, 2, 3]))).toBe(true)
  })

  it("notices when a download was cut off, wherever that was", () => {
    for (let length = 0; length < whole.length; length += 1) {
      expect(isWholePng(whole.subarray(0, length)), `${length}`).toBe(false)
    }
  })
})
