import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { pngChunks, webpChunks } from "../inspect.ts"
import { orientationIn, orientationOf } from "../metadata.ts"
import { find, join, latin, type Bytes } from "./bytes.ts"
import { clean, isBrighter } from "./clean.ts"
import * as make from "./fixtures.ts"

const { isIn, secret, segment, pngChunk, webpChunk } = make

const jfif = (...rest: (string | Uint8Array)[]) =>
  segment(0xe0, "JFIF\0", Uint8Array.of(1, 1, 0, 0, 1, 0, 1, 0, 0), ...rest)
const inJpeg = (...parts: Uint8Array[]) => make.withSegments(...parts)
const profile = make.profile()

describe("an image that a tool hands back as it came", () => {
  it.each<[string, "jpeg" | "png" | "webp", Bytes]>([
    ["the preview at the start of a JPG", "jpeg", inJpeg(jfif(secret))],
    [
      "the screen that a JPG's colors are for",
      "jpeg",
      inJpeg(segment(0xe2, "ICC_PROFILE\0\x01\x01", profile)),
    ],
    [
      "what follows Adobe's own note in a JPG",
      "jpeg",
      inJpeg(segment(0xee, "Adobe", Uint8Array.of(0, 100, 0, 0, 0, 0, 1), secret)),
    ],
    [
      "what follows the last pixel of a JPG",
      "jpeg",
      join(make.plainJpeg.subarray(0, -2), latin(secret), make.plainJpeg.subarray(-2)),
    ],
    [
      "the screen that a PNG's colors are for",
      "png",
      make.png([pngChunk("iCCP", `${secret}\0\0`, deflateSync(profile))]),
    ],
    ["the rest of a PNG's see-through color", "png", make.png([pngChunk("tRNS", secret)])],
    [
      "the screen that a WebP's colors are for",
      "webp",
      make.webp(32, [webpChunk("ICCP", profile)], []),
    ],
    ["a WebP's second picture", "webp", make.webp(0, [], [webpChunk("VP8 ", secret)])],
  ])("no longer has %s", async (_, format, bytes) => {
    expect(isIn(bytes, secret)).toBe(true)
    const cleaned = await clean(bytes, format)
    expect(cleaned).toBeDefined()
    expect(isIn(cleaned ?? bytes, secret)).toBe(false)
    expect(await clean(cleaned ?? bytes, format)).toEqual(cleaned)
  })
})

describe("the way a cleaned image is turned", () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8]
  const note = (value: number) => make.exif({ orientation: value })

  it("is what the original says", async () => {
    for (const value of all) {
      const png = make.png([pngChunk("eXIf", note(value))])
      const webp = make.webp(8, [], [webpChunk("EXIF", note(value))])
      // oxlint-disable-next-line no-await-in-loop
      const [cleanPng, cleanWebp] = [await clean(png, "png"), await clean(webp, "webp")]
      expect(orientationIn(cleanPng ?? png, "png")).toBe(value)
      expect(orientationIn(cleanWebp ?? webp, "webp")).toBe(value)
    }
  })

  it("is all that its EXIF says, and there is none if it is upright", async () => {
    const jpeg = (value: number) => inJpeg(jfif(), segment(0xe1, "Exif\0\0", note(value)))
    const cleaned = await clean(jpeg(6), "jpeg")
    const start = find(cleaned ?? latin(""), "Exif\0\0")
    expect(orientationOf(cleaned?.subarray(start, start + 32) ?? latin(""))).toBe(6)
    expect(cleaned?.length).toBe(((await clean(jpeg(1), "jpeg"))?.length ?? 0) + 36)
    expect(isIn((await clean(jpeg(1), "jpeg")) ?? latin(""), "Exif")).toBe(false)
  })

  it("is said by the first of two notes, before a PNG's pixels and at a WebP's end", async () => {
    const png = make.png([pngChunk("eXIf", note(6)), pngChunk("eXIf", note(3))])
    const webp = make.webp(8, [], [webpChunk("EXIF", note(6)), webpChunk("EXIF", note(3))])
    const [cleanPng, cleanWebp] = [await clean(png, "png"), await clean(webp, "webp")]
    const names = [...pngChunks(cleanPng ?? png)].map(({ name }) => name)
    expect(names.filter((name) => name === "eXIf")).toHaveLength(1)
    expect(names.indexOf("eXIf")).toBeLessThan(names.indexOf("IDAT"))
    expect([...webpChunks(cleanWebp ?? webp)].map(({ name }) => name).slice(-1)).toEqual(["EXIF"])
    expect(orientationIn(cleanPng ?? png, "png")).toBe(6)
    expect(orientationIn(cleanWebp ?? webp, "webp")).toBe(6)
  })
})

describe("an image that can't be cleaned", () => {
  context("when it is cut off or has more pixels than it says", () => {
    it("gives nothing back, so that nobody takes it for clean", async () => {
      const more = join(
        make.pngStart,
        make.pngHeader,
        pngChunk("IDAT", make.pixels, secret),
        pngChunk("IEND"),
      )
      expect(await clean(more, "png")).toBeUndefined()
      expect(await clean(make.png().subarray(0, 40), "png")).toBeUndefined()
      expect(await clean(make.plainJpeg.subarray(0, -2), "jpeg")).toBeUndefined()
      expect(await clean(make.webp(0, [], []).subarray(0, 40), "webp")).toBeUndefined()
    })
  })
})

describe("whether a photo had extra brightness for HDR screens", () => {
  const gain = (name: string) => inJpeg(segment(0xe1, "http://ns.adobe.com/xap/1.0/\0", name))

  it("is told by the second picture behind it", async () => {
    for (const name of ["hdrgm:Version", "HDRGainMap:HDRGainMapVersion"]) {
      const photo = join(make.plainJpeg, gain(name))
      expect(isBrighter(photo, "jpeg")).toBe(true)
      // oxlint-disable-next-line no-await-in-loop
      expect(isBrighter((await clean(photo, "jpeg")) ?? photo, "jpeg")).toBe(false)
    }
  })

  it("isn't told by any other second picture, or by what is left of the notes on it", () => {
    const small = segment(0xe1, "Exif\0\0", make.exif({ thumbnail: make.plainJpeg }))
    const note = segment(0xe1, "http://ns.adobe.com/xap/1.0/\0", "hdrgm:Version")
    expect(isBrighter(join(make.plainJpeg, make.plainJpeg), "jpeg")).toBe(false)
    expect(isBrighter(inJpeg(small, note), "jpeg")).toBe(false)
    expect(isBrighter(make.png([], [], "hdrgm:"), "png")).toBe(false)
  })
})
