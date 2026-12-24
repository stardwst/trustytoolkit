import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Bytes } from "./bytes.ts"
import { readAll } from "./exiftool.ts"
import * as make from "./fixtures.ts"
import { cleanPhoto } from "./photo.ts"

const { isIn, secret, segment, pngChunk, webpChunk } = make

const exifMark = "Exif\0\0"

const jfif = (thumbnail: string): Bytes =>
  segment(0xe0, "JFIF\0", Uint8Array.of(1, 2, 1, 0, 72, 0, 72, thumbnail.length / 3, 1), thumbnail)

describe("the resolution in a JPG", () => {
  it("stays, without the small picture behind it", async () => {
    const small = `${secret}${secret}${secret}`
    const { bytes, removed } = await cleanPhoto(make.withSegments(jfif(small)))
    expect(removed).toEqual([{ kind: "thumbnail" }])
    expect(isIn(bytes, secret)).toBe(false)
    expect(bytes).toEqual((await cleanPhoto(make.withSegments(jfif("")))).bytes)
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
      const results = await Promise.all(originals.map(cleanPhoto))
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
        expect((await cleanPhoto(bytes)).bytes).toEqual(bytes)
      }
    },
    20_000,
  )

  context("when the first EXIF block doesn't say it", () => {
    it("is what the next one says, as in most browsers", async () => {
      const next = segment(0xe1, exifMark, make.exif({ orientation: 6 }))
      const only = await cleanPhoto(make.withSegments(next))
      for (const first of ["", "MM\0*\0\0\0\u0008\0\0\0\0\0\0"]) {
        const photo = make.withSegments(segment(0xe1, exifMark, first), next)
        // oxlint-disable-next-line no-await-in-loop
        expect((await cleanPhoto(photo)).bytes).toEqual(only.bytes)
      }
    })
  })

  context("when the EXIF starts with an unusual byte", () => {
    it("stays, as Chromium and WebKit go by it", async () => {
      const data = make.exif({ orientation: 6 })
      const odd = await cleanPhoto(make.withSegments(segment(0xe1, "Exif\0\u00ff", data)))
      const usual = await cleanPhoto(make.withSegments(segment(0xe1, exifMark, data)))
      expect(odd.bytes).toEqual(usual.bytes)
      expect(odd.removed.map(({ kind }) => kind)).toEqual(["exif"])
    })
  })

  context("when two EXIF blocks disagree", () => {
    it("is what the first one says, as in browsers", async () => {
      const blocks = [6, 3].map((orientation) =>
        segment(0xe1, exifMark, make.exif({ orientation })),
      )
      const { bytes } = await cleanPhoto(make.withSegments(...blocks))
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
    const { bytes, removed, kept } = await cleanPhoto(photo(make.profile()))
    expect(removed).toEqual([{ kind: "profile", name: `${secret} screen` }])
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
    expect((await cleanPhoto(bytes)).bytes).toEqual(bytes)
  })

  it("keep the name of a color space that anyone can use", async () => {
    const { bytes } = await cleanPhoto(inJpeg(make.profile("Display P3")))
    expect(readAll("jpg", bytes)[0]?.["ICC_Profile:ProfileDescription"]).toBe("Display P3")
  })

  context("when the profile says that it is for an unknown kind of numbers", () => {
    it("leaves it out, as browsers don't use it either", async () => {
      const odd = make.profile()
      odd.set([0x4a, 0x61, 0x6e, 0x65], 16)
      const { bytes, removed, kept } = await cleanPhoto(inJpeg(odd))
      expect(removed).toEqual([{ kind: "other" }])
      expect(kept.colors).toBe(false)
      expect(bytes).toEqual((await cleanPhoto(make.plainJpeg)).bytes)
    })
  })

  context("when the profile is damaged", () => {
    it("leaves it out", async () => {
      const { bytes, kept } = await cleanPhoto(inJpeg(make.profile().subarray(0, 300)))
      expect(kept.colors).toBe(false)
      expect(bytes).toEqual((await cleanPhoto(make.plainJpeg)).bytes)
    })
  })
})
