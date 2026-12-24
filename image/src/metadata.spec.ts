import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { concat, exif, jpeg, png, webp } from "./fixtures.ts"
import { isSideways, leveled, orientationIn, orientationOf } from "./metadata.ts"

const read = (bytes: Uint8Array | undefined): string => String.fromCharCode(...(bytes ?? []))

describe("orientationOf", () => {
  /** The same data with other bytes from `at` on. */
  const changed = (at: number, ...bytes: number[]) => {
    const data = exif(6)
    data.set(bytes, at)
    return data
  }

  it("reads the number in either byte order", () => {
    const big = concat("MM", [0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 8, 0, 0])
    expect(orientationOf(exif(6))).toBe(6)
    expect(orientationOf(big)).toBe(8)
  })

  it("reads it behind the name that a JPG puts first, which some programs copy into a PNG", () => {
    expect(orientationOf(concat("Exif\0\0", exif(6)))).toBe(6)
  })

  context("when the data is cut off", () => {
    it("takes the picture for upright, even if the number itself is still there", () => {
      const end = 22
      expect(orientationOf(exif(6).subarray(0, end))).toBe(6)
      for (let length = 0; length < end; length += 1) {
        expect(orientationOf(exif(6).subarray(0, length)), `${length} bytes`).toBe(1)
      }
    })
  })

  context("when the data is damaged", () => {
    it("takes the picture for upright, as every browser does", () => {
      expect(orientationOf(changed(1, 0x4d)), "byte order").toBe(1)
      expect(orientationOf(changed(0, 0x58, 0x58)), "no byte order").toBe(1)
      expect(orientationOf(changed(2, 0)), "not a TIFF file").toBe(1)
      expect(orientationOf(changed(4, 0xff, 0xff)), "nothing where it points").toBe(1)
      expect(orientationOf(changed(12, 4)), "another kind of number").toBe(1)
      expect(orientationOf(changed(14, 2)), "two numbers").toBe(1)
      expect(orientationOf(changed(18, 9)), "no such orientation").toBe(1)
    })
  })
})

describe("isSideways", () => {
  const header = concat([8], "012345678")

  it("is so for a WebP or PNG that says it is turned, as not every browser turns it", () => {
    const turned = (value: number) =>
      webp(["VP8X", header], ["VP8 ", "photo"], ["EXIF", exif(value)])
    expect(isSideways(turned(6), "webp")).toBe(true)
    expect(isSideways(turned(1), "webp")).toBe(false)
    expect(isSideways(png([["eXIf", exif(6)]]), "png")).toBe(true)
    expect(isSideways(png([["eXIf", exif(1)]]), "png")).toBe(false)
    expect(isSideways(png(), "png")).toBe(false)
  })

  it("isn't for a JPG, which browsers turn themselves", () => {
    expect(isSideways(jpeg({ orientation: 6 }), "jpeg")).toBe(false)
  })
})

describe("a picture that says how it is turned", () => {
  const files = {
    png: png([
      ["iCCP", "P3"],
      ["eXIf", exif(6)],
    ]),
    webp: webp(["VP8X", concat([8], "012345678")], ["VP8 ", "photo"], ["EXIF", exif(6)]),
  }

  for (const format of ["png", "webp"] as const) {
    context(`when it is a ${format}`, () => {
      it("no longer says so once it is leveled, and is otherwise the same", () => {
        expect(orientationIn(files[format], format)).toBe(6)
        const level = leveled(files[format], format)
        expect(orientationIn(level, format)).toBe(1)
        expect(read(level)).toContain(format === "png" ? "pixels" : "photo")
      })

      it("counts as upright if the end is missing", () => {
        expect(orientationIn(files[format].subarray(0, 30), format)).toBe(1)
      })
    })
  }
})
