import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Bytes } from "./bytes.ts"
import { readAll } from "./exiftool.ts"
import * as make from "./fixtures.ts"
import { clean } from "./photo.ts"

const { isIn, secret, segment, pngChunk, webpChunk } = make

const exifMark = "Exif\0\0"

const jfif = (thumbnail: string): Bytes =>
  segment(0xe0, "JFIF\0", Uint8Array.of(1, 2, 1, 0, 72, 0, 72, thumbnail.length / 3, 1), thumbnail)

describe("the resolution in a JPG", () => {
  it("stays, without the small picture behind it", async () => {
    const small = `${secret}${secret}${secret}`
    const { bytes, found } = await clean(make.withSegments(jfif(small)))
    expect(found).toEqual([{ type: "thumbnail", values: [] }])
    expect(isIn(bytes, secret)).toBe(false)
    expect(bytes).toEqual((await clean(make.withSegments(jfif("")))).bytes)
    expect(readAll("jpg", bytes)[0]).toMatchObject({ "JFIF:XResolution": 72 })
  })
})

describe("the way a photo is turned", () => {
  const turned = [1, 2, 3, 4, 5, 6, 7, 8]
  const photos: [string, string, (orientation: number) => Bytes][] = [
    [
      "JPG",
      "jpg",
      (value) => make.withSegments(segment(0xe1, exifMark, make.exif({ orientation: value }))),
    ],
    ["PNG", "png", (value) => make.png([pngChunk("eXIf", make.exif({ orientation: value }))])],
    [
      "WebP",
      "webp",
      (value) => make.webp(8, [], [webpChunk("EXIF", make.exif({ orientation: value }))]),
    ],
  ]

  it.each(photos)(
    "is all that stays of a %s's EXIF",
    async (_, ending, photo) => {
      const originals = turned.map(photo)
      const results = await Promise.all(originals.map(clean))
      const before = readAll(ending, ...originals)
      const after = readAll(ending, ...results.map(({ bytes }) => bytes))
      for (const [index, { bytes, kept }] of results.entries()) {
        expect(kept.turned).toBe(index > 0)
        expect(isIn(bytes, secret)).toBe(false)
        const left = Object.entries(after[index] ?? {})
          .filter(([name, value]) => after[0]?.[name] !== value)
          .filter(([name]) => !["File:ExifByteOrder", "RIFF:WebP_Flags"].includes(name))
        const orientation = before[index]?.["IFD0:Orientation"]
        expect(orientation).toBeTruthy()
        expect(left).toEqual(index === 0 ? [] : [["IFD0:Orientation", orientation]])
        // oxlint-disable-next-line no-await-in-loop
        expect((await clean(bytes)).bytes).toEqual(bytes)
      }
    },
    20_000,
  )

  context("when two EXIF blocks disagree", () => {
    it("is what the first one says, as in browsers", async () => {
      const blocks = [6, 3].map((orientation) =>
        segment(0xe1, exifMark, make.exif({ orientation })),
      )
      const { bytes } = await clean(make.withSegments(...blocks))
      expect(readAll("jpg", bytes)[0]?.["IFD0:Orientation"]).toBe("Rotate 90 CW")
    })
  })
})

describe("the colors of a photo", () => {
  const inJpeg = (value: Bytes) => make.withSegments(segment(0xe2, "ICC_PROFILE\0\x01\x01", value))
  const photos: [string, string, (value: Bytes) => Bytes][] = [
    ["JPG", "jpg", inJpeg],
    ["PNG", "png", (value) => make.png([pngChunk("iCCP", `${secret}\0\0`, deflateSync(value))])],
    ["WebP", "webp", (value) => make.webp(32, [webpChunk("ICCP", value)], [])],
  ]

  it.each(photos)("stay in a %s, but not whose screen they are for", async (_, ending, photo) => {
    const { bytes, found, kept } = await clean(photo(make.profile()))
    expect(found).toEqual([{ type: "profile", values: [`${secret} screen`] }])
    expect(kept.colors).toBe(true)
    expect(isIn(bytes, secret)).toBe(false)
    expect(isIn(bytes, "Zq7H")).toBe(false)
    const [before = {}, after = {}] = readAll(ending, photo(make.profile()), bytes)
    const colors = Object.keys(before).filter((name) =>
      /ICC.*(MatrixColumn|TRC|WhitePoint|Illuminant|ColorSpaceData)/.test(name),
    )
    expect(colors.length).toBeGreaterThan(7)
    for (const name of colors) expect(after[name], name).toEqual(before[name])
    expect(after).toMatchObject({
      "ICC_Profile:ProfileDescription": "RGB",
      "ICC_Profile:ProfileCopyright": "Not stated",
      "ICC-header:ProfileDateTime": "2000:01:01 00:00:00",
    })
    expect((await clean(bytes)).bytes).toEqual(bytes)
  })

  it("keep the name of a color space that anyone can use", async () => {
    const { bytes } = await clean(inJpeg(make.profile("Display P3")))
    expect(readAll("jpg", bytes)[0]?.["ICC_Profile:ProfileDescription"]).toBe("Display P3")
  })

  context("when the profile says that it is for an unknown kind of numbers", () => {
    it("leaves it out, as browsers don't use it either", async () => {
      const odd = make.profile()
      odd.set([0x4a, 0x61, 0x6e, 0x65], 16)
      const { bytes, found, kept } = await clean(inJpeg(odd))
      expect(found).toEqual([{ type: "other", values: [] }])
      expect(kept.colors).toBe(false)
      expect(bytes).toEqual((await clean(make.plainJpeg)).bytes)
    })
  })

  context("when the profile is damaged", () => {
    it("leaves it out", async () => {
      const { bytes, kept } = await clean(inJpeg(make.profile().subarray(0, 300)))
      expect(kept.colors).toBe(false)
      expect(bytes).toEqual((await clean(make.plainJpeg)).bytes)
    })
  })
})
