import { deflateSync } from "node:zlib"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { four, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"
import { colors, gray, inPng, list, png, profile, wide, withParts } from "./odd.ts"
import { cleanPhoto } from "./photo.ts"

const { pngChunk, segment } = make

/** Numbers as somebody would use them to mark a photo: small, large, and any in between. */
const tokens = Array.from({ length: 300 }, (_, index) =>
  index < 256 ? index : Math.imul(index, 0x9e3779b1) >>> 0,
)

/** A few of them, for a value that can be in many places. */
const some = tokens.filter((_, index) => index % 8 === 0)

const before = (...chunks: Bytes[]): Bytes => png(colors, chunks)
const bright = pngChunk("gAMA", four(100_000))
const mixed = pngChunk("cHRM", ...wide.map(four))
const standard = pngChunk("sRGB", Uint8Array.of(0))

const orders = <Item>(items: readonly Item[]): Item[][] =>
  items.length === 0
    ? [[]]
    : items.flatMap((item) =>
        orders(items.filter((other) => other !== item)).map((rest) => [item].concat(rest)),
      )

/** A photo with a color profile that has other bytes in some places. */
const onProfile = (...changes: [at: number, value: Bytes][]): Bytes => {
  const all = new Uint8Array(profile)
  for (const [at, value] of changes) all.set(value, at)
  return make.withSegments(segment(0xe2, "ICC_PROFILE\0", Uint8Array.of(1, 1), all))
}

/** The same in a PNG, where Chromium also goes by one for an unknown kind of numbers. */
const inPicture = (at: number, value: Bytes): Bytes => {
  const all = new Uint8Array(profile)
  all.set(value, at)
  return before(pngChunk("iCCP", "x\0\0", deflateSync(all)))
}

/** The entry of its red, which has a name, a place and a size. */
const red = 132 + 4 * 12
const redAt = viewOf(profile).getUint32(red + 4)
const redAs = (kind: Bytes, size: number): Bytes => onProfile([redAt, kind], [red + 8, four(size)])
const kindOfRed = profile.slice(redAt, redAt + 4)
const sizes = [0, 1, 3, 4, 7, 8, 12, 19, 20, 21, 5000, 0x5a713748, 0xffffffff]

const inJpeg = (all: Bytes): Bytes =>
  make.withSegments(segment(0xe2, "ICC_PROFILE\0", Uint8Array.of(1, 1), all))
const withTable = (start: Bytes, size: number): Bytes =>
  inJpeg(withParts([["B2A0", join(start, new Uint8Array(size))]]))
const packed = new Uint8Array(deflateSync(profile))
/** With a name of some letters, and without some bytes at its end. */
const named = (letters: number, method: number, cut: number, ...rest: Bytes[]): Bytes =>
  before(
    pngChunk(
      "iCCP",
      "x".repeat(letters),
      Uint8Array.of(0, method),
      packed.subarray(0, Math.max(0, packed.length - cut)),
      ...rest,
    ),
    bright,
  )

const colorsOf = make.webpChunk("ICCP", profile)
const ways = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 77, 0x5a71]
const wayUp = (...values: number[]): Bytes =>
  join(
    latin("MM\0*"),
    four(8),
    two(values.length),
    ...values.map((value) => join(two(0x0112), two(3), four(1), two(value), two(0))),
    four(0),
  )
const exifWith = (...values: number[]): Bytes => segment(0xe1, "Exif\0\0", wayUp(...values))

const part = (index: number, count: number, data: Bytes): Bytes =>
  segment(0xe2, "ICC_PROFILE\0", Uint8Array.of(index, count), data)
const [start, end] = [profile.slice(0, 300), profile.slice(300)]
/** Numbers of a part, and of how many there are, with ones that can't be. */
const counts = [0, 1, 2, 3, 90].flatMap((index) =>
  [0, 1, 2, 3, 90].map((count) => [index, count] as const),
)

type Room = [
  what: string,
  photos: Bytes[],
  /** How many different files may come out. */
  most: number,
  /** How many of these a correct file can have too, so they say nothing. */
  usual: number,
  /** How often a file can have it. */
  times?: number,
]

const rooms: Room[] = [
  [
    "the resolution for printing",
    Array.from({ length: 1400 }, (_, value) =>
      make.withSegments(
        segment(0xe0, "JFIF\0", Uint8Array.of(1, 1, 1), two(value), two(value), two(0)),
      ),
    ),
    // The usual ones, and none.
    18,
    1,
  ],
  [
    "unused bits of a see-through gray",
    tokens.map((token) => png(gray(1), [pngChunk("tRNS", two((token << 1) & 0xffff))])),
    2,
    1,
  ],
  [
    "what follows a see-through color",
    ["", ...tokens.map((token) => join(four(token), latin("Zq7")))].map((rest) =>
      before(pngChunk("tRNS", two(8), two(16), two(128), rest)),
    ),
    2,
    1,
  ],
  [
    "a standard for colors",
    tokens.slice(0, 256).map((token) => before(pngChunk("sRGB", Uint8Array.of(token)))),
    5,
    4,
  ],
  [
    "the order of what is said about colors",
    orders([inPng, standard, bright, mixed]).map((chunks) => before(...chunks)),
    // Basic colors only stay, as zeros, behind a profile that a standard follows.
    10,
    1,
  ],
  [
    "the side of the list of colors",
    [before(bright, list), before(list, bright)],
    2,
    1,
    // The profile, standard, brightness, basic colors, code, two for HDR, and what is see-through.
    8,
  ],
  [
    "a list of colors that no pixel needs",
    tokens.map((token) => before(pngChunk("PLTE", four(token).subarray(1)), bright)),
    1,
    1,
  ],
  [
    "the way up, if browsers don't agree on it",
    ways.flatMap((one) =>
      ways
        .map((other) => make.withSegments(exifWith(one, other)))
        .concat([
          make.withSegments(segment(0xe1, "Exif\0", Uint8Array.of(one), wayUp(one))),
          make.withSegments(exifWith(), exifWith(one)),
          make.withSegments(exifWith(one), exifWith(6)),
        ]),
    ),
    // Each of 8 in Chromium with each of 8 in Firefox. Or 7 in Chromium alone, or in WebKit alone.
    78,
    8,
  ],
  [
    "the way a profile is split",
    counts
      .flatMap((first) =>
        counts.map((second) =>
          make.withSegments(part(...first, profile), part(...second, new Uint8Array())),
        ),
      )
      .concat(
        counts.flatMap(([, count]) => [
          make.withSegments(part(1, count, profile)),
          make.withSegments(part(2, count, end), part(1, count, start)),
          make.withSegments(
            part(2, count, end),
            part(1, count, start),
            part(3, count, new Uint8Array()),
          ),
        ]),
      ),
    // It is found by all, by none, or by some.
    8,
    2,
  ],
  [
    "the place of a WebP's color profile",
    [0, 32].flatMap((marks) => [
      make.webp(marks, [colorsOf], []),
      make.webp(marks, [], [colorsOf]),
    ]),
    3,
    2,
  ],
  [
    "the length of a profile",
    tokens.map((token) => onProfile([0, four(token)])).concat(onProfile()),
    3,
    1,
  ],
  [
    "the version of a profile",
    // All that exist end in a zero.
    [...tokens, ...Array.from({ length: 160 }, (_, index) => index * 16)].map((token) =>
      onProfile([8, two(token & 0xffff)]),
    ),
    12,
    10,
  ],
  ["what follows the version", tokens.map((token) => onProfile([10, two(token & 0xffff)])), 2, 1],
  [
    "the maker, date and use of a profile",
    some.flatMap((token) =>
      [4, 24, 28, 32, 40, 48, 52, 56, 80, 84, 100].map((at) => onProfile([at, four(token)])),
    ),
    1,
    1,
  ],
  [
    "what a profile is for",
    ["mntr", "scnr", "prtr", "spac"]
      .map((kind) => onProfile([12, latin(kind)]))
      .concat(tokens.map((token) => onProfile([12, four(token)]))),
    6,
    5,
  ],
  [
    "the kind of numbers in a profile",
    ["RGB ", "GRAY", "CMYK"]
      .map((kind) => inPicture(16, latin(kind)))
      .concat(tokens.map((token) => inPicture(16, four(token)))),
    4,
    3,
  ],
  [
    "the mark of a profile",
    tokens.map((token) => onProfile([36, four(token)])).concat(onProfile()),
    2,
    1,
  ],
  ["the use of a profile", tokens.map((token) => onProfile([64, four(token)])), 6, 4],
  [
    "the white of a profile",
    tokens
      .flatMap((token) => [68, 72, 76].map((at) => onProfile([at, four(token)])))
      .concat(onProfile()),
    2,
    1,
  ],
  [
    "a part of a profile",
    [kindOfRed, ...some.map(four)].flatMap((kind) => sizes.map((size) => redAs(kind, size))),
    9,
    1,
    // Six for colors, a code, and the light that it was made for.
    8,
  ],
  [
    "a table of a profile",
    ["mft1", "mft2", "mAB ", "mBA ", "Zq7H"].flatMap((kind) =>
      [0, 1, 2, 3, 4, 5, 6, 90].flatMap((inputs) =>
        [0, 1, 2, 3, 4, 5, 6, 90].flatMap((outputs) =>
          [12, 40, 60, 5000].map((size) =>
            withTable(join(latin(kind), four(0), Uint8Array.of(inputs, outputs, 2, 0)), size),
          ),
        ),
      ),
    ),
    26,
    1,
    // Two that are read, and one that is only checked.
    3,
  ],
  [
    "a part that is there twice",
    tokens
      .map((token) => inJpeg(withParts([["rTRC", join(kindOfRed, four(token))]])))
      .concat(onProfile()),
    2,
    1,
  ],
  [
    "the name and sum of a PNG's profile",
    [1, 20, 79, 80, 81, 90, 200]
      .flatMap((size) =>
        [0, 1].flatMap((method) => [0, 2, 4, 300].map((cut) => named(size, method, cut))),
      )
      .concat(tokens.map((token) => named(1, 0, 4, four(token)))),
    6,
    2,
  ],
]

/** What comes out of a photo, or nothing if it is refused. */
const outcome = async (photo: Bytes): Promise<Bytes[]> => {
  try {
    return [(await cleanPhoto(photo)).bytes]
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("damaged.")) return []
    throw error
  }
}

/** As many different files as come out of these. */
const outcomes = async (photos: Bytes[]): Promise<Bytes[]> => {
  const cleaned = (await Promise.all(photos.map(outcome))).flat()
  return [...new Map(cleaned.map((bytes) => [text(bytes), bytes])).values()]
}

/**
 * Tries to carry a mark through each value that stays although it is wrong. What the product document
 * says about that comes from here.
 */
describe("how much of a mark gets through", () => {
  it.each(rooms)(
    "in %s: only what it takes for the look",
    async (_, photos, most) => {
      const results = await outcomes(photos)
      expect(results.length).toBe(most)
      expect(results.some((bytes) => make.isIn(bytes, "Zq7"))).toBe(false)
    },
    20_000,
  )

  it("is less than 100 bits in all, as the product document says", () => {
    const bits = rooms.map(([, , most, usual, times = 1]) => Math.log2(most / usual) * times)
    expect(bits.reduce((all, one) => all + one, 0)).toBeLessThan(100)
  })
})
