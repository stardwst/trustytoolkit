import { describe, expect, it } from "@trustytoolkit/utils/test"

import { four, isSame, join, latin, two, viewOf, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"
import { colors, gray, inPng, list, png, profile, wide } from "./odd.ts"
import { cleanPhoto } from "./photo.ts"

const { pngChunk, segment } = make

/** Numbers as somebody would use them to mark a photo: small, large, and any in between. */
const tokens = Array.from({ length: 300 }, (_, index) =>
  index < 256 ? index : Math.imul(index, 0x9e3779b1) >>> 0,
)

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

/** The entry of its red, which has a name, a place and a size. */
const red = 132 + 4 * 12
const redAt = viewOf(profile).getUint32(red + 4)
const redAs = (kind: Bytes, size: number): Bytes => onProfile([redAt, kind], [red + 8, four(size)])
const kindOfRed = profile.slice(redAt, redAt + 4)
const sizes = [0, 1, 3, 4, 7, 8, 12, 19, 20, 21, 5000, 0x5a713748, 0xffffffff]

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
    24,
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
    "the byte that fills up the name of the EXIF",
    tokens
      .slice(0, 256)
      .map((token) =>
        make.withSegments(
          segment(0xe1, "Exif\0", Uint8Array.of(token), make.exif({ orientation: 6 })),
        ),
      ),
    2,
    1,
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
    tokens.flatMap((token) =>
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
      .map((kind) => onProfile([16, latin(kind)]))
      .concat(tokens.map((token) => onProfile([16, four(token)]))),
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
    [kindOfRed, ...tokens.map(four)].flatMap((kind) => sizes.map((size) => redAs(kind, size))),
    9,
    1,
    20,
  ],
]

/** As many different files as come out of these. */
const outcomes = async (photos: Bytes[]): Promise<Bytes[]> => {
  const cleaned = await Promise.all(photos.map(async (photo) => (await cleanPhoto(photo)).bytes))
  return cleaned.filter((one, index) => cleaned.findIndex((other) => isSame(one, other)) === index)
}

/**
 * Tries to carry a mark through each value that stays although it is wrong. What the product document
 * says about that comes from here.
 */
describe("how much of a mark gets through", () => {
  it.each(rooms)("in %s: only what it takes for the look", async (_, photos, most) => {
    const results = await outcomes(photos)
    expect(results.length).toBe(most)
    expect(results.some((bytes) => make.isIn(bytes, "Zq7"))).toBe(false)
  })

  it("is less than 100 bits in all, as the product document says", () => {
    const bits = rooms.map(([, , most, usual, times = 1]) => Math.log2(most / usual) * times)
    expect(bits.reduce((all, one) => all + one, 0)).toBeLessThan(100)
  })
})
