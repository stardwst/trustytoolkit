import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { concat, exif } from "../fixtures.ts"
import { decodeJpeg } from "./decodeJpeg.ts"
import type { Picture } from "./picture.ts"

// The decoder answers with the browser's ImageData, which Node.js doesn't have.
vi.stubGlobal(
  "ImageData",
  class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number,
    ) {}
  },
)

// The real decoder. Only the address that the build gives its WebAssembly is swapped for it.
vi.mock("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm?url", async () => {
  const { readFileSync: read } = await import("node:fs")
  const { createRequire: from } = await import("node:module")
  const bytes = read(from(import.meta.url).resolve("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm"))
  return { default: `data:application/wasm;base64,${bytes.toString("base64")}` }
})

const fromBase64 = (text: string) => Uint8Array.from(Buffer.from(text, "base64"))

/** 16 by 8 pixels: red, (230, 40, 40), on top, and blue, (40, 90, 200), below. */
const sample = fromBase64(
  "/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIABADAREAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAXEAADAQAAAAAAAAAAAAAAAAAAFWOi/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAYH/8QAGhEAAgIDAAAAAAAAAAAAAAAAABdko2Xi4//aAAwDAQACEQMRAD8AkDCeipVM2vc1F6423kGE9BUza9w9cbbyP//Z",
)
/** The same for print, with four inks. */
const print = fromBase64(
  "/9j/7gAOQWRvYmUAZAAAAAAA/9sAQwADAgIDAgIDAwMDBAMDBAUIBQUEBAUKBwcGCAwKDAwLCgsLDQ4SEA0OEQ4LCxAWEBETFBUVFQwPFxgWFBgSFBUU/8AAFAgACAAQBEMRAE0RAFkRAEsRAP/EABgAAQADAQAAAAAAAAAAAAAAAAABBggJ/8QAHxAAAQIGAwAAAAAAAAAAAAAAABlnFBhiZqbkoaXj/9oADgRDAE0AWQBLAAA/ALosM0mS6hlCVO6Ov9SUNHrxTdOpEBXwFhmkyXUEqd0df6hDR68U3RAV8H//2Q==",
)

const withExif = (orientation: number) => {
  const content = concat("Exif\0\0", exif(orientation))
  return concat([0xff, 0xd8, 0xff, 0xe1, 0, content.length + 2], content, sample.subarray(2))
}

/** Whether a pixel is one of the sample's colors, give or take what a JPG loses. */
const isNear = ({ pixels, stride }: Picture, x: number, y: number, color: number[]) =>
  color.every((value, at) => Math.abs((pixels[y * stride + x * 4 + at] ?? 0) - value) < 8)

const red = [230, 40, 40, 255]
const blue = [40, 90, 200, 255]

describe("reading a JPG", () => {
  it("gives its pixels", async () => {
    const { picture, losses } = await decodeJpeg(sample)
    expect(picture).toMatchObject({ width: 16, height: 8 })
    expect(isNear(picture, 1, 1, red)).toBe(true)
    expect(isNear(picture, 14, 6, blue)).toBe(true)
    expect(losses).toEqual([])
  })

  context("when the phone was held on its side", () => {
    it("turns it upright, and says that its details are gone", async () => {
      const { picture, losses } = await decodeJpeg(withExif(6))
      expect(picture).toMatchObject({ width: 8, height: 16 })
      // What was on top is on the right.
      expect(isNear(picture, 6, 1, red)).toBe(true)
      expect(isNear(picture, 1, 14, blue)).toBe(true)
      expect(losses).toEqual(["details"])
    })
  })

  context("when it can't be read", () => {
    const refused = (bytes: Uint8Array<ArrayBuffer>, problem: string) =>
      expect(decodeJpeg(bytes)).rejects.toMatchObject({ problem })

    it("calls a rare kind by its name, rather than damaged", async () => {
      await refused(print, "kind")
      // The header of the pixels says how they are stored, and how many bits a color has.
      const start = sample.findIndex((byte, at) => byte === 0xff && sample[at + 1] === 0xc0)
      const finer = sample.slice()
      finer[start + 4] = 12
      await refused(finer, "kind")
      const lossless = sample.slice()
      lossless[start + 1] = 0xc3
      await refused(lossless, "kind")
    })

    it("says why, and can go on with the next", async () => {
      await refused(new TextEncoder().encode("not an image"), "format")
      await refused(sample.slice(0, 200), "damaged")
      // 65,535 pixels each way, which are more than any phone has room for.
      const huge = sample.slice()
      const frame = huge.findIndex((byte, at) => byte === 0xff && huge[at + 1] === 0xc0)
      huge.set([0xff, 0xff, 0xff, 0xff], frame + 5)
      await refused(huge, "size")
      expect((await decodeJpeg(sample)).picture.width).toBe(16)
    })
  })
})
