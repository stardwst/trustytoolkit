import { deflateSync } from "node:zlib"

import { four, join, latin, text, two, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"

/**
 * Pictures with values that are wrong, rare, or in the wrong place, of which some browser may go by
 * one that another passes over. Each comes with the same picture as it looks once it is clean. The
 * specs compare the two, and the E2E tests look at them in browsers.
 */
export type Odd = [what: string, before: Bytes, after: Bytes]

const { pngChunk, segment, webpChunk } = make

const bytes = (...values: number[]): Bytes => Uint8Array.of(...values)

const [width, height] = [32, 16]

/** Rows of pixels, each with the byte in front that says it is stored as it is. */
const rows = (size: number, value: (x: number, y: number) => number): Bytes =>
  new Uint8Array(
    deflateSync(
      join(
        ...Array.from({ length: height }, (_, y) =>
          bytes(0, ...Array.from({ length: size }, (__, x) => value(x, y) & 255)),
        ),
      ),
    ),
  )

type Pixels = { depth: number; type: number; data: Bytes }

export const gray = (depth: number): Pixels => ({
  depth,
  type: 0,
  data: rows((width * depth) / 8, (x, y) => x * 37 + y * 11),
})
export const colors: Pixels = {
  depth: 8,
  type: 2,
  data: rows(width * 3, (x, y) => [Math.floor(x / 3) * 8, y * 16, 128][x % 3] ?? 0),
}
/** Each pixel is one of four colors in a list. */
const listed: Pixels = { depth: 2, type: 3, data: rows(width / 4, () => 0b00011011) }

export const png = (
  { depth, type, data }: Pixels,
  before: Bytes[] = [],
  after: Bytes[] = [],
): Bytes =>
  join(
    make.pngStart,
    pngChunk("IHDR", four(width), four(height), bytes(depth, type, 0, 0, 0)),
    ...before,
    pngChunk("IDAT", data),
    ...after,
    pngChunk("IEND"),
  )

export const list = pngChunk("PLTE", bytes(255, 0, 0, 0, 255, 0, 0, 0, 255, 200, 200, 200))
const seeThrough = (...values: number[]): Bytes => pngChunk("tRNS", ...values.map(two))
const listedSeeThrough = (...values: number[]): Bytes => pngChunk("tRNS", bytes(...values))
const brightness = (value: number): Bytes => pngChunk("gAMA", four(value))
const usual = 45_455
const mixture = (...values: number[]): Bytes => pngChunk("cHRM", ...values.map(four))
const white = [31_270, 32_900]
export const wide = [...white, 68_000, 32_000, 26_500, 69_000, 15_000, 6000]
const code = (...values: number[]): Bytes => pngChunk("cICP", bytes(...values))
const intent = (...values: number[]): Bytes => pngChunk("sRGB", bytes(...values))

/** Which color is see-through, as numbers that have more bits than a pixel. */
const grays: Odd[] = (
  [
    [1, 0x0001, 0x0001],
    [1, 0x00ff, 0x00ff],
    [1, 0x5a71, 0x00ff],
    [1, 0x5a70, 0x00fe],
    [1, 0x5a01, 0x0001],
    [2, 0x0042, 0x00fe],
    [2, 0x5a03, 0x0003],
    [4, 0x3725, 0x00f5],
    [4, 0x3705, 0x0005],
    [8, 0x5a25, 0x0025],
    [16, 0x2550, 0x2550],
  ] as const
).map(([depth, value, left]) => [
  `a see-through ${value.toString(16)} in gray with ${depth} bits`,
  png(gray(depth), [seeThrough(value)]),
  png(gray(depth), [seeThrough(left)]),
])

const plain = png(colors)
const plainListed = png(listed, [list])

export const oddPngs: Odd[] = [
  ...grays,
  [
    "a see-through color with more bits than a pixel",
    png(colors, [seeThrough(0x5a08, 0x7110, 0x3780)]),
    png(colors, [seeThrough(8, 16, 128)]),
  ],
  [
    "a see-through color that is too long",
    png(colors, [pngChunk("tRNS", two(8), two(16), two(128), make.secret)]),
    png(colors, [pngChunk("tRNS", two(8), two(16), two(128), "\0")]),
  ],
  [
    "a see-through gray that is too long",
    png(gray(2), [pngChunk("tRNS", two(0x5a71), make.secret)]),
    png(gray(2), [pngChunk("tRNS", two(0x00fd), "\0")]),
  ],
  [
    "more see-through colors than there are",
    png(listed, [list, listedSeeThrough(0, 99, 200, 255, 7, 7)]),
    png(listed, [list, listedSeeThrough(0, 99, 200, 255, 0)]),
  ],
  ["a see-through color that is too short", png(colors, [seeThrough(8, 16)]), plain],
  ["a see-through color behind the pixels", png(colors, [], [seeThrough(8, 16, 128)]), plain],
  [
    "see-through colors in front of the list",
    png(listed, [listedSeeThrough(0, 99), list]),
    plainListed,
  ],
  [
    "see-through colors on both sides of the list",
    png(listed, [listedSeeThrough(9), list, listedSeeThrough(0, 99)]),
    png(listed, [list, listedSeeThrough(0, 99)]),
  ],
  ...[1, 15, 16, 20_000, 100_000, 625_000_001, 0x7fffffff, 0xffffffff].map((value): Odd => {
    const picture = png(colors, [brightness(value)])
    return [`a brightness of ${value}`, picture, picture]
  }),
  ["a brightness of zero", png(colors, [brightness(0)]), png(colors, [brightness(0)])],
  [
    "a brightness of zero in front of another",
    png(colors, [brightness(0), brightness(100_000), brightness(20_000)]),
    png(colors, [brightness(0), brightness(100_000)]),
  ],
  ["a brightness that is too long", png(colors, [pngChunk("gAMA", four(100_000), four(1))]), plain],
  ["a brightness behind the pixels", png(colors, [], [brightness(100_000)]), plain],
  [
    "a second brightness",
    png(colors, [brightness(100_000), brightness(20_000)]),
    png(colors, [brightness(100_000)]),
  ],
  [
    "a brightness behind the list of colors",
    png(listed, [list, brightness(100_000)]),
    png(listed, [list, brightness(100_000)]),
  ],
  ["wide colors without a brightness", png(colors, [mixture(...wide)]), plain],
  [
    "wide colors that can't be",
    png(colors, [brightness(usual), mixture(...white, 80_000, ...wide.slice(3))]),
    png(colors, [brightness(usual), mixture(...white, 80_000, ...wide.slice(3))]),
  ],
  [
    "wide colors that are all zero",
    png(colors, [brightness(usual), mixture(...wide.map(() => 0))]),
    png(colors, [brightness(usual)]),
  ],
  [
    "a standard and a brightness",
    png(colors, [intent(0), brightness(100_000)]),
    png(colors, [intent(0), brightness(100_000)]),
  ],
  [
    "a brightness and wide colors, and then a standard",
    png(colors, [brightness(100_000), mixture(...wide), intent(0)]),
    png(colors, [brightness(100_000), mixture(...wide), intent(0)]),
  ],
  [
    "a brightness, and then a standard that doesn't exist",
    png(colors, [brightness(100_000), intent(9)]),
    png(colors, [brightness(100_000), intent(4)]),
  ],
  [
    "a brightness behind a list that no pixel needs",
    png(colors, [list, brightness(100_000)]),
    png(colors, [pngChunk("PLTE", bytes(0, 0, 0)), brightness(100_000)]),
  ],
  [
    "a standard that doesn't exist, and a brightness",
    png(colors, [intent(9), brightness(100_000)]),
    png(colors, [intent(4), brightness(100_000)]),
  ],
  [
    "a standard behind the pixels, and a brightness",
    png(colors, [brightness(100_000)], [intent(0)]),
    png(colors, [brightness(100_000)]),
  ],
  [
    "a code for the colors, and a brightness",
    png(colors, [code(9, 16, 0, 1), brightness(100_000)]),
    png(colors, [code(9, 16, 0, 1), brightness(100_000)]),
  ],
  ["a code for the colors behind the pixels", png(colors, [], [code(9, 16, 0, 1)]), plain],
  ["how exact the colors are", png(colors, [pngChunk("sBIT", bytes(3, 3, 3))]), plain],
  [
    "a color for the background",
    png(colors, [seeThrough(8, 16, 128), pngChunk("bKGD", two(255), two(0), two(0))]),
    png(colors, [seeThrough(8, 16, 128)]),
  ],
]

export const profile = make.profile("Display P3")
/** The same colors, as they come out: without who made them, and in the order of the cleaner. */
export const inPng = pngChunk("iCCP", "Zq7\0\0", new Uint8Array(deflateSync(profile)))

/** Color profiles next to something else that is said about the colors. */
export const oddCompany: Odd[] = [
  [
    "a standard and wide colors behind it",
    png(colors, [inPng, intent(1), mixture(...wide)]),
    png(colors, [inPng, intent(1), mixture(...wide)]),
  ],
  [
    "a brightness in front of it",
    png(colors, [brightness(100_000), inPng]),
    png(colors, [brightness(100_000), inPng]),
  ],
  [
    "a standard and wide colors in front of it, and a brightness behind it",
    png(colors, [intent(0), mixture(...wide), inPng, brightness(100_000)]),
    png(colors, [intent(0), mixture(...wide), inPng, brightness(100_000)]),
  ],
]

const inJpeg = (value: Uint8Array): Bytes =>
  make.withSegments(segment(0xe2, "ICC_PROFILE\0", bytes(1, 1), value))
const profileWith = (at: number, value: Uint8Array): Bytes => {
  const all = new Uint8Array(profile)
  all.set(value, at)
  return inJpeg(all)
}

/**
 * Places at the start of a color profile where a wrong value makes some browsers pass over all of it.
 * A profile that was wrong there still is, by a value that is the same for all.
 */
export const oddProfiles: Odd[] = (
  [
    ["a length that is too long", 0, four(0x5a713748), four(profile.length + 1)],
    ["a length that is too short", 0, four(200), four(0)],
    ["a version that doesn't exist", 8, two(0x5a71), two(0x0900)],
    ["the version after the last one", 8, two(0x0500), two(0x0500)],
    ["a rare number behind version 4", 8, two(0x04f7), two(0x0420)],
    ["something behind the version", 10, two(0x5a71), two(1)],
    ["no mark that it is a profile", 36, latin("Zq7H"), four(0)],
    ["a use that doesn't exist", 64, latin("Zq7H"), four(0xffff)],
    ["a use just behind the last one", 64, four(0x5a71), four(4)],
    ["a kind that is zero", 12, four(0), four(0)],
    ["a kind that doesn't exist", 12, latin("Zq7H"), four(1)],
    ["a kind of numbers that doesn't exist", 16, latin("Zq7H"), four(0)],
    ["another white", 68, latin("Zq7HiddenZq7"), new Uint8Array(12)],
    ["a part without a size", 152, four(0), four(0)],
    ["a color with a size that is too small", 188, four(3), four(0)],
    ["a color with half of its size", 188, four(10), four(8)],
    ["a color with a size that is too big", 188, four(0x5a713748), four(0x7fffff00)],
    ["nearly the same white", 68, four(0xf6d7), four(0xf6d6)],
  ] as const
).map(([what, at, value, left]) => [what, profileWith(at, value), profileWith(at, left)])

const withExif = make.withSegments
const inExif = (data: Uint8Array, name = "Exif\0\0"): Bytes => segment(0xe1, name, data)
const oddName = "Exif\0Z"
const oddNameLeft = "Exif\0\u00ff"

/** The way up alone, as the cleaner writes it. */
const wayUp = (value: number): Bytes =>
  join(latin("MM\0*"), four(8), two(1), two(0x0112), two(3), four(1), two(value), two(0), four(0))
const turned = make.exif({ orientation: 6 })

/** The size of `plain.jpg`, which is shown at half of that if it has 144 pixels to the inch. */
const [across, down] = [48, 32]
const entry = (tag: number, type: number, ...value: Bytes[]): Bytes =>
  join(two(tag), two(type), four(1), ...value)
const density = (
  [horizontal, vertical]: readonly [Bytes, Bytes],
  [shownAcross, shownDown]: readonly [number, number],
  unit = 2,
): Bytes =>
  join(
    latin("MM\0*"),
    four(8),
    two(4),
    entry(0x011a, 5, four(62)),
    entry(0x011b, 5, four(70)),
    entry(0x0128, 3, two(unit), two(0)),
    entry(0x8769, 4, four(78)),
    four(0),
    horizontal,
    vertical,
    two(2),
    entry(0xa002, 4, four(shownAcross)),
    entry(0xa003, 4, four(shownDown)),
    four(0),
  )
const half = [across / 2, down / 2] as const
const perInch = (value: number, of = 1): readonly [Bytes, Bytes] => {
  const number = join(four(value * of), four(of))
  return [number, number]
}
const halved = density(
  [join(four(across * 72), four(half[0])), join(four(down * 72), four(half[1]))],
  half,
)

export const oddExifs: Odd[] = [
  ["an odd start", withExif(inExif(turned, oddName)), withExif(inExif(wayUp(6), oddNameLeft))],
  [
    "an odd start, and then a usual one",
    withExif(inExif(turned, oddName), inExif(make.exif({ orientation: 3 }))),
    withExif(inExif(wayUp(6), oddNameLeft)),
  ],
  [
    "a usual start, and then an odd one",
    withExif(inExif(make.exif({ orientation: 3 })), inExif(turned, oddName)),
    withExif(inExif(wayUp(3))),
  ],
  [
    "twice as many pixels to the inch",
    withExif(inExif(density(perInch(144, 7), half))),
    withExif(inExif(halved)),
  ],
  [
    "twice as many pixels to the inch, after an odd start",
    withExif(inExif(density(perInch(144), half), oddName)),
    withExif(inExif(halved, oddNameLeft)),
  ],
  [
    "more pixels to the inch than its size says",
    withExif(inExif(density(perInch(144), [across, down]))),
    withExif(),
  ],
  [
    "twice as many pixels to the centimeter",
    withExif(inExif(density(perInch(144), half, 3))),
    withExif(),
  ],
]

const { transparent } = make
const partOf = (name: string): Bytes => {
  const view = new DataView(transparent.buffer, transparent.byteOffset)
  let at = 12
  while (text(transparent.subarray(at, at + 4)) !== name) {
    const size = view.getUint32(at + 4, true)
    at += 8 + size + (size % 2)
  }
  return transparent.slice(at + 8, at + 8 + view.getUint32(at + 4, true))
}
const [header, clear, pixels] = [partOf("VP8X"), partOf("ALPH"), partOf("VP8 ")]
const webp = (marks: number, ...chunks: Bytes[]): Bytes =>
  make.webpFile(webpChunk("VP8X", bytes(marks, 0, 0, 0), header.subarray(4)), ...chunks)
const [alpha, picture] = [webpChunk("ALPH", clear), webpChunk("VP8 ", pixels)]
const colorsOf = webpChunk("ICCP", profile)

export const oddWebps: Odd[] = [
  ["no mark for what is see-through", webp(0, alpha, picture), webp(0, alpha, picture)],
  ["a mark for something see-through that isn't there", webp(16, picture), webp(16, picture)],
  ["colors that the header doesn't mention", webp(16, colorsOf, alpha, picture), transparent],
  ["a mark for colors that aren't there", webp(48, alpha, picture), transparent],
]

/** What browsers show in different ways, and no other file could show like that in each of them. */
export const unclear: [what: string, bytes: Bytes][] = [
  ["a PNG with two color profiles", png(colors, [inPng, inPng])],
  [
    "a PNG with a color profile and two brightnesses",
    png(colors, [brightness(100_000), inPng, brightness(usual)]),
  ],
  [
    "a PNG with a standard and two brightnesses",
    png(colors, [brightness(100_000), brightness(usual), intent(0)]),
  ],
  ["a PNG with a color profile and two standards", png(colors, [intent(0), inPng, intent(0)])],
  [
    "a WebP with something unknown about its see-through parts",
    webp(16, webpChunk("ALPH", Uint8Array.of((clear[0] ?? 0) | 0x80), clear.subarray(1)), picture),
  ],
  [
    "a color profile with more parts than any has",
    inJpeg(join(profile.subarray(0, 128), four(101), new Uint8Array(101 * 12))),
  ],
]
