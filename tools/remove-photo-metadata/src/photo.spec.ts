import { deflateSync } from "node:zlib"

import { four, join, latin, text, two, type Bytes } from "@trustytoolkit/image/clean/bytes"
import { plant, readAll } from "@trustytoolkit/image/clean/exiftool"
import * as make from "@trustytoolkit/image/clean/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { FindingType } from "./findings.ts"
import { clean, inspect } from "./photo.ts"

const { isIn, secret, segment, pngChunk, webpChunk } = make

type Case = [what: string, photo: Bytes, found: FindingType[]]

const exifMark = "Exif\0\0"
const xmpMark = "http://ns.adobe.com/xap/1.0/\0"

/** A picture inside of another one, with a place of its own. */
const inner = join(
  make.plainJpeg.subarray(0, 2),
  segment(0xe1, exifMark, make.placeOnly()),
  segment(0xfe, secret),
  make.plainJpeg.subarray(2),
)

const extended = (content: string, start: number, whole: number): Bytes =>
  segment(
    0xe1,
    "http://ns.adobe.com/xmp/extension/\0",
    "0123456789ABCDEF0123456789ABCDEF",
    four(whole),
    four(start),
    content,
  )

const long = make.xmp(`<exif:GPSLatitude>52,30N</exif:GPSLatitude><dc:title>${secret}</dc:title>`)

const jpegs: Case[] = [
  [
    "EXIF with the place, camera, serial number, maker's note and date",
    make.withSegments(segment(0xe1, exifMark, make.exif())),
    ["location", "date", "camera", "serial", "maker"],
  ],
  [
    "a small picture in the EXIF that has a place of its own",
    make.withSegments(segment(0xe1, exifMark, make.exif({ thumbnail: inner }))),
    ["location", "date", "camera", "serial", "text", "maker", "thumbnail"],
  ],
  [
    "a second EXIF block",
    make.withSegments(
      segment(0xe1, exifMark, "MM\0*", four(8), two(0), four(0)),
      segment(0xe1, exifMark, make.exif()),
    ),
    ["location", "date", "camera", "serial", "maker", "other"],
  ],
  ["XMP", make.withSegments(segment(0xe1, xmpMark, make.xmp())), ["person"]],
  [
    "XMP that goes on in further segments",
    make.withSegments(
      extended(long.slice(0, 200), 0, long.length),
      extended(long.slice(200), 200, long.length),
    ),
    ["location", "text"],
  ],
  [
    "IPTC with a name, a city and a caption",
    make.withSegments(
      segment(
        0xed,
        "Photoshop 3.0\0",
        make.resource(
          0x0404,
          join(make.iptc(80, secret), make.iptc(90, `${secret} City`), make.iptc(120, secret)),
        ),
      ),
    ),
    ["location", "person", "text"],
  ],
  [
    "Photoshop's own small picture",
    make.withSegments(
      segment(0xed, "Photoshop 3.0\0", make.resource(0x040c, join(new Uint8Array(28), inner))),
    ),
    ["thumbnail"],
  ],
  ["a comment", make.withSegments(segment(0xfe, secret)), ["text"]],
  [
    "a small picture of its own",
    make.withSegments(segment(0xe0, "JFXX\0\x10", inner)),
    ["thumbnail"],
  ],
  [
    "a signed history",
    make.withSegments(segment(0xeb, "JP\0\x01\0\0\0\x01\0\0\0\x40jumbc2pa", secret)),
    ["credentials"],
  ],
  [
    "segments that nobody knows",
    make.withSegments(segment(0xe5, secret), segment(0xef, secret), segment(0xf3, secret)),
    ["other"],
  ],
  ["bytes between the segments", make.between(latin(secret)), ["other"]],
  [
    "a second picture, as phones and 3D cameras save it",
    join(make.withSegments(segment(0xe2, "MPF\0MM\0*", four(8), two(0), four(0))), inner),
    ["location", "text", "picture", "other"],
  ],
  [
    "a video, as phones save it with a photo",
    join(make.plainJpeg, four(24), latin(`ftypmp42${secret}`)),
    ["video"],
  ],
  ["what an earlier, longer file left behind", join(make.plainJpeg, latin(secret)), ["leftover"]],
]

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex")

const international = (name: string, value: string, packed = false): Bytes =>
  pngChunk(
    "iTXt",
    `${name}\0`,
    Uint8Array.of(packed ? 1 : 0, 0),
    "en\0",
    "name\0",
    packed ? deflateSync(value) : value,
  )

const pngs: Case[] = [
  [
    "EXIF",
    make.png([pngChunk("eXIf", make.exif({ thumbnail: inner }))]),
    ["location", "date", "camera", "serial", "text", "maker", "thumbnail"],
  ],
  [
    "EXIF behind the pixels",
    make.png([], [pngChunk("eXIf", make.exif())]),
    ["location", "date", "camera", "serial", "maker"],
  ],
  ["a text", make.png([pngChunk("tEXt", "Author\0", secret)]), ["person"]],
  ["a packed text", make.png([pngChunk("zTXt", "Comment\0\0", deflateSync(secret))]), ["text"]],
  ["an international text", make.png([], [international("Title", secret)]), ["text"]],
  ["a packed international text", make.png([international("prompt", secret, true)]), ["text"]],
  ["XMP", make.png([international("XML:com.adobe.xmp", long)]), ["location", "text"]],
  [
    "EXIF that a program wrote as letters",
    make.png([
      pngChunk(
        "zTXt",
        "Raw profile type exif\0\0",
        deflateSync(`\nexif\n    ${make.exif().length}\n${hex(make.exif())}\n`),
      ),
    ]),
    ["location", "date", "camera", "serial", "maker"],
  ],
  ["a signed history", make.png([pngChunk("caBX", secret)]), ["credentials"]],
  ["a chunk that nobody knows", make.png([pngChunk("zqXx", secret)]), ["other"]],
  ["a known chunk that is too long", make.png([pngChunk("gAMA", four(45455), secret)]), ["other"]],
  [
    "the rest of a screenshot from before it was cropped",
    make.png([], [], `IDAT${secret}`),
    ["leftover"],
  ],
]

const webps: Case[] = [
  [
    "EXIF",
    make.webp(8, [], [webpChunk("EXIF", make.exif({ thumbnail: inner }))]),
    ["location", "date", "camera", "serial", "text", "maker", "thumbnail"],
  ],
  ["XMP", make.webp(4, [], [webpChunk("XMP ", long)]), ["location", "text"]],
  ["a chunk that nobody knows", make.webp(0, [webpChunk("ZQXX", secret)], []), ["other"]],
  ["a signed history", make.webp(0, [], [webpChunk("C2PA", secret)]), ["credentials"]],
  ["something behind the end", join(make.webp(0, [], []), latin(secret)), ["leftover"]],
]

const place = [
  "-GPSLatitude=52.5",
  "-GPSLatitudeRef=N",
  "-GPSLongitude=21.25",
  "-GPSLongitudeRef=E",
]

/** What ExifTool itself writes, the way that other programs do. */
const everything = [
  ...place,
  "-Make=Trusted",
  `-Model=${secret}`,
  `-SerialNumber=${secret}`,
  `-OwnerName=${secret}`,
  `-LensModel=${secret}`,
  `-Artist=${secret}`,
  "-DateTimeOriginal=2024:05:03 14:05:09",
  `-UserComment=${secret}`,
  `-XPComment=${secret}`,
  `-XMP-dc:Creator=${secret}`,
  `-XMP-xmpMM:DocumentID=${secret}`,
  "-XMP-exif:GPSLatitude=52.5",
  `-XMP-mwg-rs:RegionName=${secret}`,
  `-ImageDescription=${secret}`,
]

const all: [format: string, ending: string, plain: Bytes, cases: Case[]][] = [
  ["JPG", "jpg", make.plainJpeg, jpegs],
  ["PNG", "png", make.png(), pngs],
  ["WebP", "webp", make.webp(0, [], []), webps],
  ["HEIC", "heic", make.plainHeic, []],
]

describe.each(all)("a %s without its details", (_, ending, plain, cases) => {
  context.each(cases)("when it has %s", (_what, photo, found) => {
    it("is the same as if it had never been there, and the page can say that it was", async () => {
      expect(isIn(photo, secret)).toBe(true)
      const result = await clean(photo)
      expect(result.found.map(({ type }) => type)).toEqual(found)
      expect((await inspect(photo)).found).toEqual(result.found)
      expect(isIn(result.bytes, secret)).toBe(false)
      expect(result.bytes).toEqual((await clean(plain)).bytes)
    })
  })

  context("when another program wrote as much as it could", () => {
    it("has nothing left that this program can read, and the same picture", async () => {
      const photo = plant(plain, ending, ...everything)
      const result = await clean(photo)
      expect(result.found).toContainEqual({ type: "location", values: ["52.5000, 21.2500"] })
      expect(result.found).toContainEqual({ type: "camera", values: [`Trusted ${secret}`] })
      expect(result.bytes).toEqual((await clean(plain)).bytes)
      const [before = {}, after = {}, never = {}] = readAll(ending, photo, result.bytes, plain)
      expect(Object.values(before).filter((value) => value === secret).length).toBeGreaterThan(8)
      expect(after).toEqual(never)
      expect(after["File:ImageDataHash"]).toMatch(/^[\da-f]{32}$/)
      expect(after["File:ImageDataHash"]).toBe(before["File:ImageDataHash"])
    }, 20_000)
  })

  context("when it has none", () => {
    it("says so, and stays as it is once it is clean", async () => {
      const { bytes, found } = await clean(plain)
      expect(found).toEqual([])
      expect((await clean(bytes)).bytes).toEqual(bytes)
    })
  })

  context("when it is cut short", () => {
    it("is refused, wherever it ends", async () => {
      // The last byte of the WebP only fills it up.
      for (let end = 16; end < plain.length - 1; end += 7) {
        // oxlint-disable-next-line no-await-in-loop
        await expect(clean(plain.subarray(0, end)), `${end} bytes`).rejects.toThrow("damaged")
      }
    })
  })
})

describe("a PNG that says when it was last changed", () => {
  it("doesn't say so anymore", async () => {
    const date = pngChunk("tIME", two(2024), Uint8Array.of(5, 3, 14, 5, 9))
    const { bytes, found } = await clean(make.png([], [date]))
    expect(found).toEqual([{ type: "date", values: [] }])
    expect(bytes).toEqual((await clean(make.png())).bytes)
  })
})

describe("an animation", () => {
  it("still moves, without what its pictures have beside them", async () => {
    const [png, webp] = [make.animatedPng(), make.animatedWebp()]
    const noted = pngChunk("tEXt", "Comment\0", secret)
    expect((await clean(make.animatedPng(noted))).bytes).toEqual((await clean(png)).bytes)
    expect((await clean(png)).bytes).toEqual(png)
    const inside = make.animatedWebp(webpChunk("XMP ", long), webpChunk("ZQXX", secret))
    const result = await clean(inside)
    expect(result.found.map(({ type }) => type)).toEqual(["location", "text", "other"])
    expect(result.bytes).toEqual(webp)
  })
})

describe("a file of another kind", () => {
  it("is refused", async () => {
    const avif = join(four(20), latin("ftypavif\0\0\0\0mif1"))
    for (const bytes of [latin("not a photo"), latin("GIF89a"), avif, new Uint8Array()]) {
      // oxlint-disable-next-line no-await-in-loop
      await expect(inspect(bytes)).rejects.toThrow("format")
    }
  })
})

describe("what the specs look for", () => {
  it("is found where it is packed or written in another way", () => {
    expect(isIn(make.png([pngChunk("zTXt", "a\0\0", deflateSync(secret))]), secret)).toBe(true)
    expect(isIn(latin(hex(latin(secret))), secret)).toBe(true)
    expect(text(latin(secret))).toBe(secret)
  })
})
