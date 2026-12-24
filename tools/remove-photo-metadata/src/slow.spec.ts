import { deflateSync } from "node:zlib"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { four, join, latin, two, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"
import { inspect } from "./photo.ts"

const { segment, pngChunk, webpChunk } = make

/** One detail, over and over. */
const repeat = (count: number, entry: Uint8Array): Bytes =>
  join(latin("MM\0*"), four(8), two(count), ...Array.from({ length: count }, () => entry), four(0))

const inJpeg = (data: Uint8Array): Bytes => make.withSegments(segment(0xe1, "Exif\0\0", data))

const box = (type: string, ...data: Uint8Array[]): Bytes => {
  const content = join(...data)
  return join(four(content.length + 8), latin(type), content)
}

const many = (count: number, part: Uint8Array): Bytes =>
  new Uint8Array(count * part.length).map((_, index) => part[index % part.length] ?? 0)

/** A HEIC whose list of places claims to have 65,535 for each of its parts, none of which has a size. */
const places = (): Bytes => {
  const rows = Array.from({ length: 5000 }, (_, id) => join(two(id), two(0), two(0xffff)))
  const zeros = four(0)
  return join(
    box("ftyp", latin("heic\0\0\0\0mif1heic")),
    box(
      "meta",
      zeros,
      box("pitm", zeros, two(1)),
      box("iinf", zeros, two(0)),
      box("iloc", zeros, two(0), two(rows.length), ...rows),
      box("iprp", box("ipco"), box("ipma", zeros, zeros)),
    ),
  )
}

const long = `${"exif:DateTimeOriginal ".repeat(2800)}`

/** Small files that would take minutes to read for a program that believes all they say. */
const files: [what: string, photo: () => Uint8Array][] = [
  [
    "5,000 texts that are all in the same place",
    () => inJpeg(repeat(5000, join(two(0x010e), two(2), four(60_000), four(8)))),
  ],
  [
    "5,000 lists that are all the same one",
    () => inJpeg(repeat(5000, join(two(0x8769), two(4), four(1), four(8)))),
  ],
  [
    "a list that says that it comes next again",
    () => {
      const loop = repeat(1, join(two(0x8825), two(4), four(1), four(8)))
      loop.set(four(8), loop.length - 4)
      return inJpeg(loop)
    },
  ],
  [
    "20,000 long texts in a PNG",
    () =>
      make.png([
        pngChunk("eXIf", repeat(20_000, join(two(0x010e), two(2), four(240_000), four(8)))),
      ]),
  ],
  [
    "XMP with the same name over and over",
    () =>
      make.withSegments(
        ...Array.from({ length: 200 }, () => segment(0xe1, "http://ns.adobe.com/xap/1.0/\0", long)),
      ),
  ],
  [
    "five million bytes that only fill up",
    () =>
      join(
        make.plainJpeg.subarray(0, -2),
        new Uint8Array(5_000_000).fill(255),
        make.plainJpeg.subarray(-1),
      ),
  ],
  ["a million segments", () => make.withSegments(many(1_000_000, segment(0xe5)))],
  ["500,000 chunks", () => make.png([many(500_000, pngChunk("zqXx"))])],
  [
    "a text that unpacks to 200 MB",
    () =>
      make.png(
        Array.from({ length: 20 }, () =>
          pngChunk(
            "zTXt",
            "a\0\0",
            deflateSync(new Uint8Array(200_000_000).subarray(0, 50_000_000)),
          ),
        ),
      ),
  ],
  [
    "pixels that unpack to far more than there are",
    () =>
      join(
        make.pngStart,
        make.pngHeader,
        pngChunk("IDAT", deflateSync(new Uint8Array(200_000_000))),
        pngChunk("IEND"),
      ),
  ],
  [
    "a size that no device could show",
    () =>
      join(
        make.pngStart,
        pngChunk("IHDR", four(2_000_000_000), four(2_000_000_000), Uint8Array.of(16, 6, 0, 0, 0)),
        pngChunk("IDAT", deflateSync(new Uint8Array(100_000_000))),
        pngChunk("IEND"),
      ),
  ],
  ["500,000 parts of a WebP", () => join(make.webp(0, [], []), many(500_000, webpChunk("ZQXX")))],
  ["327 million places in a HEIC", places],
  ["a million empty parts of a HEIC", () => join(make.plainHeic, many(1_000_000, box("free")))],
]

describe("a file that is made to take long", () => {
  it.each(files)(
    "is read or refused within seconds: %s",
    async (_, photo) => {
      const bytes = photo()
      const start = performance.now()
      await inspect(bytes).catch((error: Error) => expect(error.message).toContain("damaged"))
      // They take well below a second. The rest is for a busy computer.
      expect(performance.now() - start).toBeLessThan(5000)
    },
    30_000,
  )
})
