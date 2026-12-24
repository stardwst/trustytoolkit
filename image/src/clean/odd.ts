import { deflateSync } from "node:zlib"

import { four, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"
import { plain as plainProfile } from "./profile.ts"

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
const rows = (size: number, value: (x: number, y: number) => number, count = height): Bytes =>
  new Uint8Array(
    deflateSync(
      join(
        ...Array.from({ length: count }, (_, y) =>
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
/** Only the first two of these. */
const few: Pixels = { ...listed, data: rows(width / 4, () => 0b00010001) }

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
/** As long as a number that points to somebody. */
const token = "Zq7HiddenZq7Hidd"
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
  ] as const
).map(([depth, value, left]) => [
  `a see-through ${value.toString(16)} in gray with ${depth} bits`,
  png(gray(depth), [seeThrough(value)]),
  png(gray(depth), [seeThrough(left)]),
])

const plain = png(colors)
/** The same, but for one pixel, which is black. Its color was see-through. */
const cleared = (left: number, top: number): Pixels => ({
  ...colors,
  data: rows(width * 3, (x, y) =>
    Math.floor(x / 3) === left && y === top
      ? 0
      : ([Math.floor(x / 3) * 8, y * 16, 128][x % 3] ?? 0),
  ),
})
/** The list without its red, which was see-through. */
const redless = pngChunk("PLTE", bytes(0, 0, 0, 0, 255, 0, 0, 0, 255, 200, 200, 200))
const withPixels = (data: Bytes, ...chunks: Bytes[]): Bytes => png({ ...colors, data }, chunks)
const plainListed = png(listed, [list])

export const oddPngs: Odd[] = [
  ...grays,
  [
    "a see-through color with more bits than a pixel",
    png(colors, [seeThrough(0x5a08, 0x7110, 0x3780)]),
    png(cleared(1, 1), [seeThrough(0, 0, 0)]),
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
  [
    "more see-through colors than there can be",
    png(listed, [list, pngChunk("tRNS", new Uint8Array(257))]),
    plainListed,
  ],
  [
    "more see-through colors than there are, and then as many",
    png(listed, [
      list,
      listedSeeThrough(0, 99, 200, 255, 7),
      listedSeeThrough(9),
      listedSeeThrough(8),
    ]),
    png(listed, [list, listedSeeThrough(0, 99, 200, 255, 0), listedSeeThrough(9)]),
  ],
  [
    "a see-through color that is too long, and then a right one",
    png(colors, [seeThrough(8, 16, 128, 0x5a71), seeThrough(16, 16, 128)]),
    png(colors, [pngChunk("tRNS", two(8), two(16), two(128), "\0"), seeThrough(16, 16, 128)]),
  ],
  [
    "a see-through color that is too short, and then a right one",
    png(colors, [seeThrough(8, 16), seeThrough(16, 16, 128)]),
    png(cleared(2, 1), [seeThrough(0, 0, 0)]),
  ],
  [
    "something behind the packed pixels",
    withPixels(join(colors.data, latin("Zq7Hidden")), brightness(100_000)),
    withPixels(colors.data, brightness(100_000)),
  ],
  [
    "rows below the last one",
    withPixels(
      rows(width * 3, (x, y) => x * y, height + 3),
      brightness(100_000),
    ),
    withPixels(
      rows(width * 3, (x, y) => x * y),
      brightness(100_000),
    ),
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
    png(listed, [redless, listedSeeThrough(0, 99)]),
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
    "wide colors that divide by zero",
    png(colors, [brightness(220_000), mixture(31_270, 0, ...wide.slice(2))]),
    png(colors, [brightness(220_000), mixture(...wide.map(() => 0))]),
  ],
  [
    "a brightness and wide colors, one of them at the edge",
    png(colors, [brightness(220_000), mixture(...wide.slice(0, 7), 0)]),
    png(colors, [brightness(220_000), mixture(...wide.slice(0, 7), 0)]),
  ],
  [
    "how bright it is, and the screen it was made on",
    png(colors, [
      code(9, 16, 0, 1),
      pngChunk("mDCV", token, four(4_000_000), "Zq7H"),
      pngChunk("cLLI", four(2_000_000), "Zq7H"),
    ]),
    png(colors, [code(9, 16, 0, 1), pngChunk("cLLI", four(2_000_000), four(0))]),
  ],
  [
    "only the screen that it was made on",
    png(colors, [code(9, 18, 0, 1), pngChunk("mDCV", token, four(4_000_000), "Zq7H")]),
    png(colors, [code(9, 18, 0, 1), pngChunk("cLLI", four(4_000_000), four(0))]),
  ],
  [
    "colors in its list that no pixel has",
    png(few, [
      pngChunk("PLTE", bytes(255, 0, 0, 0, 0, 255), "Zq7Hid"),
      listedSeeThrough(0, 99, 90, 113),
    ]),
    png(few, [
      pngChunk("PLTE", bytes(0, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0)),
      listedSeeThrough(0, 99, 255, 255),
    ]),
  ],
  [
    "a brightness of the wrong length in front of another",
    png(colors, [pngChunk("gAMA", two(1)), brightness(100_000)]),
    png(colors, [brightness(100_000)]),
  ],
  [
    "an empty standard, and a brightness",
    png(colors, [brightness(100_000), pngChunk("sRGB")]),
    png(colors, [brightness(100_000)]),
  ],
  ["a code for the colors that is too short", png(colors, [code(9, 16, 0)]), plain],
  [
    "a standard and a brightness",
    png(colors, [intent(0), brightness(100_000)]),
    png(colors, [intent(0), brightness(100_000)]),
  ],
  [
    "a brightness and wide colors, and then a standard",
    png(colors, [brightness(100_000), mixture(...wide), intent(0)]),
    png(colors, [brightness(100_000), intent(0)]),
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
    png(cleared(1, 1), [seeThrough(0, 0, 0)]),
  ],
]

/** Rows of pixels with numbers of 8 or 16 bits, of which the last says how see-through each is. */
const veiled = (type: 4 | 6, depth: 8 | 16, isCleared: boolean): Pixels => {
  const [numbers, size] = [type === 4 ? 2 : 4, depth / 8]
  const step = numbers * size
  return {
    depth,
    type,
    data: rows(width * step, (at, y) => {
      const x = Math.floor(at / step)
      const clear = [0, 90, 255][Math.floor(x / 4) % 3] ?? 0
      if (at % step >= step - size) return clear
      if (clear > 0) return y * 16
      return isCleared ? 0 : (token.codePointAt((at + y * width * step) % 16) ?? 0)
    }),
  }
}

/** The same rows with other numbers in place of some. */
const instead = (depth: 8 | 16, type: 0 | 2, black: number, clear: number): Pixels => {
  const step = (type === 0 ? 1 : 3) * (depth / 8)
  return {
    depth,
    type,
    data: rows(width * step, (at) => {
      const [x, isLast] = [Math.floor(at / step), at % step === step - 1]
      if (x % 4 === 1) return isLast ? black : 0
      return x % 4 === 2 ? (clear < 0 ? 0x5a : isLast ? clear : 0) : 200
    }),
  }
}

/** Colors under parts that are see-through in every browser, which nobody sees. */
export const oddHidden: Odd[] = [
  ...([4, 6] as const).flatMap((type) =>
    ([8, 16] as const).map((depth): Odd => [
      `letters under see-through parts of ${type === 4 ? "a gray" : "colors"} with ${depth} bits`,
      png(veiled(type, depth, false)),
      png(veiled(type, depth, true)),
    ]),
  ),
  [
    "a color in its list that is see-through",
    png(listed, [list, listedSeeThrough(0, 99)]),
    png(listed, [redless, listedSeeThrough(0, 99)]),
  ],
  [
    "several colors in its list that are see-through",
    png(listed, [list, listedSeeThrough(255, 0, 99, 0)]),
    png({ ...listed, data: rows(width / 4, () => 0b00011001) }, [
      pngChunk("PLTE", bytes(255, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0)),
      listedSeeThrough(255, 0, 99, 255),
    ]),
  ],
  [
    "the same color in its list twice",
    png(listed, [pngChunk("PLTE", bytes(255, 0, 0, 0, 0, 255, 255, 0, 0, 200, 200, 200))]),
    png({ ...listed, data: rows(width / 4, () => 0b00010011) }, [
      pngChunk("PLTE", bytes(255, 0, 0, 0, 0, 255, 0, 0, 0, 200, 200, 200)),
    ]),
  ],
  ...([8, 16] as const).flatMap((depth) =>
    ([0, 2] as const).map((type): Odd => {
      const clear = depth === 8 ? 0x5a : 0x5a5a
      return [
        `the letter Z as the see-through ${type === 0 ? "gray" : "color"} with ${depth} bits`,
        png(instead(depth, type, 0, -1), [
          seeThrough(...Array.from({ length: type === 0 ? 1 : 3 }, () => clear)),
        ]),
        png(instead(depth, type, 0, 1), [seeThrough(...(type === 0 ? [1] : [0, 0, 1]))]),
      ]
    }),
  ),
  ["a see-through color that no pixel has", png(colors, [seeThrough(0x5a, 0x71, 0x37)]), plain],
  ["a see-through gray that no pixel has", png(gray(16), [seeThrough(0x5a71)]), png(gray(16))],
]

export const profile = make.profile("Display P3")
/** The same colors, as they come out: without who made them, and in the order of the cleaner. */
export const inPng = pngChunk("iCCP", "Zq7\0\0", new Uint8Array(deflateSync(profile)))

/** Color profiles next to something else that is said about the colors. */
export type Part = [name: string, data: Uint8Array, size?: number]

/** The profile with more parts behind the others, one after another. */
export const withParts = (parts: Part[], claim = 0): Bytes => {
  const view = viewOf(profile)
  const count = view.getUint32(128)
  const more = parts.length * 12
  const start = 132 + count * 12
  const old = Array.from({ length: count }, (_, index) => {
    const at = 132 + index * 12
    return join(
      profile.subarray(at, at + 4),
      four(view.getUint32(at + 4) + more),
      profile.subarray(at + 8, at + 12),
    )
  })
  const bodies = parts.map(([, data]) => join(data, new Uint8Array(-data.length & 3)))
  const places = parts.map(([name, data, size = data.length], index) => {
    const before = bodies.slice(0, index).reduce((sum, body) => sum + body.length, 0)
    return join(latin(name), four(profile.length + more + before), four(size))
  })
  const length = profile.length + more + bodies.reduce((sum, body) => sum + body.length, 0)
  return join(
    four(length + claim),
    profile.subarray(4, 128),
    four(count + parts.length),
    ...old,
    ...places,
    profile.subarray(start),
    ...bodies,
  )
}

const curve = (value: number): Bytes => join(latin("curv"), four(0), four(1), two(value), two(0))
/** A table for as many numbers, that mixes up the colors by some step. */
const table = (inputs: number, step: number): Bytes =>
  join(
    latin("mft2"),
    four(0),
    bytes(inputs, 3, 2, 0),
    ...[1, 0, 0, 0, 1, 0, 0, 0, 1].map((value) => four(value * 65_536)),
    two(2),
    two(2),
    ...Array.from({ length: inputs }, () => join(two(0), two(65_535))),
    ...Array.from({ length: 2 ** inputs * 3 }, (_, index) => two(6000 + ((index * step) % 40_000))),
    ...Array.from({ length: 3 }, () => join(two(0), two(65_535))),
  )
const tokens = latin(token.repeat(4))
const matrix = (...more: Uint8Array[]): Bytes => join(latin("sf32"), four(0), ...more)
const point = (value: string): Bytes => join(latin("XYZ "), four(0), latin(value))

const packed = new Uint8Array(deflateSync(profile))
const profileFor = (space: string, value: number): Bytes => {
  const all = withParts([["kTRC", curve(value)]])
  all.set(latin(space), 16)
  return pngChunk("iCCP", "x\0\0", deflateSync(all))
}

export const oddCompany: Odd[] = [
  [
    "a standard and wide colors behind it",
    png(colors, [inPng, intent(1), mixture(...wide)]),
    png(colors, [inPng, intent(1), mixture(...wide)]),
  ],
  [
    "a standard and colors of a token behind it",
    png(colors, [inPng, intent(1), pngChunk("cHRM", latin(token.repeat(2)))]),
    png(colors, [inPng, intent(1), mixture(0, 0, 0, 0, 0, 0, 0, 0)]),
  ],
  [
    "a standard and its own colors behind it, nearly",
    png(colors, [
      inPng,
      intent(1),
      mixture(...white, 64_090, 33_000, 30_000, 60_000, 15_000, 6000),
    ]),
    png(colors, [inPng, intent(1)]),
  ],
  [
    "a brightness, colors that can't be and a standard in front of it",
    png(colors, [brightness(100_000), pngChunk("cHRM", latin(token.repeat(2))), intent(1), inPng]),
    png(colors, [brightness(100_000), mixture(0, 0, 0, 0, 0, 0, 0, 0), intent(1), inPng]),
  ],
  [
    "a brightness in front of it",
    png(colors, [brightness(100_000), inPng]),
    png(colors, [brightness(100_000), inPng]),
  ],
  [
    "a standard and wide colors in front of it, and a brightness behind it",
    png(colors, [intent(0), mixture(...wide), inPng, brightness(100_000)]),
    png(colors, [intent(0), inPng, brightness(100_000)]),
  ],
  [
    "wide colors, which don't count then",
    png(colors, [inPng, mixture(...wide)]),
    png(colors, [inPng]),
  ],
  [
    "colors behind it that can't be",
    png(colors, [inPng, pngChunk("cHRM", latin(token.repeat(2)))]),
    png(colors, [inPng, mixture(...wide.map(() => 0))]),
  ],
  [
    "bytes behind it",
    png(colors, [pngChunk("iCCP", "x\0\0", packed, token)]),
    png(colors, [inPng]),
  ],
  [
    "a wrong sum at its end",
    png(colors, [pngChunk("iCCP", "x\0\0", packed.subarray(0, -4), "Zq7H"), brightness(100_000)]),
    png(colors, [pngChunk("iCCP", "x\0\0", packed.subarray(0, -4)), brightness(100_000)]),
  ],
  [
    "a name of 80 letters, and a brightness",
    png(colors, [pngChunk("iCCP", token.repeat(5), "\0\0", packed), brightness(100_000)]),
    png(colors, [pngChunk("iCCP", "x".repeat(80), "\0\0", packed), brightness(100_000)]),
  ],
  [
    "a name that is too long",
    png(colors, [pngChunk("iCCP", token.repeat(6), "\0\0", packed)]),
    plain,
  ],
  [
    "a name that is too long, and a brightness",
    png(colors, [pngChunk("iCCP", token.repeat(6), "\0\0", packed), brightness(100_000)]),
    png(colors, [pngChunk("iCCP", "x\0\u0001", packed), brightness(100_000)]),
  ],
  [
    "too little of it to matter, and a brightness",
    png(colors, [pngChunk("iCCP", "x\0\u0001", token), brightness(100_000)]),
    png(colors, [brightness(100_000)]),
  ],
  [
    "another kind of numbers, and a brightness",
    png(colors, [profileFor("CMYK", 0x0100), brightness(100_000)]),
    png(colors, [profileFor("CMYK", 0x0400), brightness(100_000)]),
  ],
  [
    "numbers for gray, and a brightness",
    png(colors, [profileFor("GRAY", 0x0100), brightness(100_000)]),
    png(colors, [profileFor("GRAY", 0x0400), brightness(100_000)]),
  ],
]

const inJpeg = (value: Uint8Array): Bytes =>
  make.withSegments(segment(0xe2, "ICC_PROFILE\0", bytes(1, 1), value))
const profileWith = (at: number, value: Uint8Array): Bytes => {
  const all = new Uint8Array(profile)
  all.set(value, at)
  return inJpeg(all)
}

/** Parts of a color profile that no browser reads, or that some of them can't. */
const overfull: Odd[] = (
  [
    ["a curve for gray", [["kTRC", join(latin("curv"), four(0), four(32), tokens)]], []],
    ["the light that it was made for", [["chad", matrix(tokens.subarray(0, 36))]], []],
    [
      "the light of its screen",
      [
        ["lumi", point("Zq7HiddenZq7")],
        ["bkpt", point("Zq7HiddenZq7")],
      ],
      [],
    ],
    [
      "tables that are only for printing",
      [
        ["A2B2", table(3, 7919)],
        ["A2B3", table(3, 7919)],
        ["B2A0", table(3, 7919)],
        ["B2A1", table(3, 9001)],
      ],
      [],
    ],
    ["a part that nobody knows", [["zq7H", tokens]], []],
    ["a light that can't be read", [["chad", latin(token)]], [["chad", new Uint8Array(8)]]],
    [
      "a table for printing that can't be read",
      [["B2A0", latin(token)]],
      [["B2A0", new Uint8Array(8)]],
    ],
    ["a table that can't be read", [["A2B0", latin(token)]], [["A2B0", new Uint8Array(8)]]],
    ["a table for four numbers", [["A2B0", table(4, 7919)]], [["A2B0", table(4, 7919)]]],
    [
      "two tables",
      [
        ["A2B0", table(3, 7919)],
        ["A2B1", table(3, 9001)],
      ],
      [
        ["A2B0", table(3, 7919)],
        ["A2B1", table(3, 9001)],
      ],
    ],
    ["a part twice", [["rTRC", curve(0x0100)]], [["gTRC", curve(0x0400)]]],
    [
      "a code for its colors",
      [["cicp", join(latin("cicp"), four(0), bytes(9, 16, 0, 1))]],
      [["cicp", join(latin("cicp"), four(0), bytes(9, 16, 0, 1))]],
    ],
    [
      "a code that stands for nothing",
      [["cicp", join(latin("cicp"), four(0), latin("Zq7H"))]],
      [["cicp", join(latin("cicp"), four(0), latin("Jane"))]],
    ],
  ] as [string, Part[], Part[]][]
).map(([what, before, after]) => [
  what,
  inJpeg(withParts([["Zq7H", latin(token)], ...before])),
  inJpeg(after.length === 0 ? profile : withParts(after)),
])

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
)
  .map(([what, at, value, left]): Odd => [what, profileWith(at, value), profileWith(at, left)])
  .concat(overfull, [
    [
      "an empty part at its end",
      inJpeg(withParts([["Zq7H", new Uint8Array()]])),
      profileWith(152, four(0)),
    ],
    [
      "a length that is a little too short",
      inJpeg(withParts([["Zq7H", latin(token)]], -4)),
      inJpeg(withParts([["Jane", latin(token)]], -12)),
    ],
  ])

/** Pieces of a color profile, each with its number and how many there are. */
const inParts = (...parts: [index: number, count: number, data: Uint8Array][]): Bytes =>
  make.withSegments(
    ...parts.map(([index, count, data]) =>
      segment(0xe2, "ICC_PROFILE\0", bytes(index, count), data),
    ),
  )
const [one, other] = [profile.subarray(0, profile.length / 2), profile.subarray(profile.length / 2)]
const none = new Uint8Array()

/** Color profiles whose parts are miscounted, which only some browsers put together. */
export const oddParts: Odd[] = [
  ["twice", inParts([1, 1, profile], [1, 1, profile]), inParts([1, 1, profile], [1, 1, none])],
  [
    "twice, in two parts each",
    inParts([1, 2, one], [2, 2, other], [1, 2, one], [2, 2, other]),
    inParts([1, 1, profile], [1, 1, none]),
  ],
  [
    "with the last part first",
    inParts([2, 2, other], [1, 2, one]),
    inParts([2, 2, other], [1, 2, one]),
  ],
  ["without one of its parts", inParts([1, 2, profile]), inParts([1, 2, profile])],
  [
    "with parts that are counted wrong",
    inParts([1, 9, one], [2, 9, other]),
    inParts([1, 2, profile]),
  ],
  ["with numbers that start at zero", inParts([0, 2, one], [1, 2, other]), inParts()],
  [
    "with an empty part at the end",
    inParts([1, 2, profile], [2, 2, none]),
    inParts([1, 2, profile], [2, 2, none]),
  ],
  [
    "with a part more than there are",
    inParts([1, 1, profile], [2, 1, latin("Zq7")]),
    inParts([1, 1, profile], [2, 1, none]),
  ],
  [
    "with an empty part, and the last one first",
    inParts([2, 3, other], [1, 3, one], [3, 3, none]),
    inParts([2, 3, other], [1, 3, one], [3, 3, none]),
  ],
]

const withExif = make.withSegments
const inExif = (data: Uint8Array, name = "Exif\0\0"): Bytes => segment(0xe1, name, data)
const oddName = "Exif\0Z"

const row = (value: number, type = 3): Bytes =>
  join(two(0x0112), two(type), four(1), type === 3 ? join(two(value), two(0)) : four(value))
const listOf = (...all: Bytes[]): Bytes =>
  join(latin("MM\0*"), four(8), two(all.length), ...all, four(0))
/** The way up alone, as the cleaner writes it. Of two, browsers take one or the other. */
const wayUp = (...values: number[]): Bytes => listOf(...values.map((value) => row(value)))
const turned = make.exif({ orientation: 6 })
const inXmp = segment(0xe1, "http://ns.adobe.com/xap/1.0/\0", "<Zq7/>")
/** Without the last bytes of its row and what follows, but with all of its number. */
const cutShort = wayUp(3).subarray(0, 20)

/** The size of `plain.jpg`, which is shown at half of that if it has 144 pixels to the inch. */
const [across, down] = [48, 32]
const entry = (tag: number, type: number, ...value: Bytes[]): Bytes =>
  join(two(tag), two(type), four(1), ...value)
export const density = (
  [horizontal, vertical]: readonly [Bytes, Bytes],
  [shownAcross, shownDown]: readonly [number, number],
  unit = 2,
  turns: readonly number[] = [],
): Bytes => {
  const end = 62 + turns.length * 12
  return join(
    latin("MM\0*"),
    four(8),
    two(4 + turns.length),
    ...turns.map((value) => row(value)),
    entry(0x011a, 5, four(end)),
    entry(0x011b, 5, four(end + 8)),
    entry(0x0128, 3, two(unit), two(0)),
    entry(0x8769, 4, four(end + 16)),
    four(0),
    horizontal,
    vertical,
    two(2),
    entry(0xa002, 4, four(shownAcross)),
    entry(0xa003, 4, four(shownDown)),
    four(0),
  )
}
export const half = [across / 2, down / 2] as const
export const perInch = (value: number, of = 1): readonly [Bytes, Bytes] => {
  const number = join(four(value * of), four(of))
  return [number, number]
}
/** The same as the cleaner writes it: the pixels, and at how many they are shown. */
const inPixels = [
  join(four(across * 72), four(half[0])),
  join(four(down * 72), four(half[1])),
] as const
const halved = density(inPixels, half)

export const oddExifs: Odd[] = [
  ["an odd start", withExif(inExif(turned, oddName)), withExif(inExif(wayUp(6, 1)))],
  [
    "an odd start, and then a usual one",
    withExif(inExif(turned, oddName), inExif(make.exif({ orientation: 3 }))),
    withExif(inExif(wayUp(6, 1))),
  ],
  [
    "a usual start, and then an odd one",
    withExif(inExif(make.exif({ orientation: 3 })), inExif(turned, oddName)),
    withExif(inExif(wayUp(3))),
  ],
  ...[0, 9].map((value): Odd => [
    `a way up of ${value}, and then a second block`,
    withExif(inExif(wayUp(value)), inExif(turned)),
    withExif(),
  ]),
  ...(
    [
      ["nothing about the way up", listOf()],
      ["something else than EXIF", latin("Zq7 hidden")],
      ["a block that is cut short", wayUp(3).subarray(0, 16)],
      ["a way up that is written as a longer number", listOf(row(3, 4))],
    ] as const
  ).map(([what, block]): Odd => [
    `${what}, and then a second block`,
    withExif(inExif(block), inExif(turned)),
    withExif(inExif(listOf()), inExif(wayUp(6))),
  ]),
  [
    "an empty block, and then a second one",
    withExif(inExif(none), inExif(turned)),
    withExif(inExif(wayUp(6, 1))),
  ],
  ["XMP in front", withExif(inXmp, inExif(turned)), withExif(inExif(wayUp(6, 1)))],
  ["two ways up", withExif(inExif(wayUp(6, 3))), withExif(inExif(wayUp(6, 3)))],
  ["a way up of 1, and another", withExif(inExif(wayUp(1, 6))), withExif(inExif(wayUp(1, 6)))],
  ["a way up of 77, and another", withExif(inExif(wayUp(77, 6))), withExif(inExif(wayUp(9, 6)))],
  [
    "a way up that is written as a longer number, and another",
    withExif(inExif(listOf(row(3, 4), row(6)))),
    withExif(inExif(wayUp(6, 1))),
  ],
  ["an end that is cut short", withExif(inExif(cutShort)), withExif(inExif(wayUp(1, 3)))],
  [
    "twice as many pixels to the inch",
    withExif(inExif(density(perInch(144, 7), half))),
    withExif(inExif(halved)),
  ],
  [
    "twice as many pixels to the inch, after an odd start",
    withExif(inExif(density(perInch(144), half), oddName)),
    withExif(inExif(none), inExif(halved)),
  ],
  [
    "twice as many pixels to the inch, and a way up after an odd start",
    withExif(inExif(density(perInch(144), half, 2, [6]), oddName)),
    withExif(inExif(none), inExif(density(inPixels, half, 2, [6]))),
  ],
  [
    "twice as many pixels to the inch, after a way up that can't be",
    withExif(inExif(density(perInch(144), half, 2, [9]))),
    withExif(inExif(none), inExif(halved)),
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
const colorsLeft = webpChunk("ICCP", plainProfile(profile)?.profile ?? none)

export const oddWebps: Odd[] = [
  ["no mark for what is see-through", webp(0, alpha, picture), webp(0, alpha, picture)],
  ["a mark for something see-through that isn't there", webp(16, picture), webp(16, picture)],
  ["colors that the header doesn't mention", webp(16, colorsOf, alpha, picture), transparent],
  [
    "colors behind the pixels",
    webp(48, alpha, picture, colorsOf),
    webp(48, alpha, picture, colorsLeft),
  ],
  ["a mark for colors that aren't there", webp(48, alpha, picture), transparent],
]

/** A PNG that says how it is turned. WebKit doesn't go by that. */
export const oddTurns: Odd[] = [
  ["two ways up", [6, 3], [6, 3]],
  ["a way up of 77, and another", [77, 6], [9, 6]],
  ["a way up of 1, and another", [1, 6], [1, 6]],
  ["the same way up twice", [6, 6], [6]],
].map(([what, before, after]) => [
  what as string,
  png(colors, [pngChunk("eXIf", wayUp(...(before as number[])))]),
  png(colors, [pngChunk("eXIf", wayUp(...(after as number[])))]),
])

const inPrint = (unit: number, x: number, y = x): Bytes =>
  make.withSegments(segment(0xe0, "JFIF\0", bytes(1, 1, unit), two(x), two(y), two(0)))
const inMeters = (x: number, y = x, unit = 1): Bytes =>
  png(colors, [pngChunk("pHYs", four(x), four(y), bytes(unit))])

/** Resolutions for printing, which no browser goes by, so they become a usual one. */
export const oddPrints: Odd[] = [
  ["301 pixels to an inch", inPrint(1, 301), inPrint(1, 300)],
  ["118 pixels to a centimeter", inPrint(2, 118), inPrint(1, 300)],
  ["the letters of a token as a resolution", inPrint(1, 0x5a71, 0x3748), inPrint(1, 1200)],
  ["pixels that aren't square", inPrint(1, 72, 144), inPrint(0, 1)],
  ["pixels that aren't square, without a unit", inPrint(0, 1, 2), inPrint(0, 1)],
  ["a unit that doesn't exist", inPrint(9, 300), inPrint(0, 1)],
  ["5,700 pixels to a meter", inMeters(5700), inMeters(5669)],
  ["a million pixels to a meter", inMeters(1_000_000), inMeters(47_244)],
  ["the letters of a token to a meter", inMeters(0x5a713748), png(colors)],
  ["pixels in a PNG that aren't square", inMeters(2835, 5669), png(colors)],
  ["pixels in a PNG that aren't square, without a unit", inMeters(1, 2, 0), png(colors)],
]

/** What browsers show in different ways, and no other file could show like that in each of them. */
export const unclear: [what: string, bytes: Bytes][] = [
  ["a JPG with EXIF that is cut short, and more", withExif(inExif(cutShort), inExif(turned))],
  ["a PNG with a list that ends within a color", png(colors, [pngChunk("PLTE", bytes(1, 2))])],
  ["a PNG without a sum behind its packed pixels", withPixels(colors.data.subarray(0, -4))],
  [
    "a PNG with a wrong sum behind its packed pixels",
    withPixels(join(colors.data.subarray(0, -4), latin("Zq7H"))),
  ],
  [
    "a PNG with a brightness and colors that can't be",
    png(colors, [brightness(100_000), pngChunk("cHRM", latin(token.repeat(2)))]),
  ],
  [
    "a PNG with a brightness and two sets of basic colors",
    png(colors, [mixture(...wide), mixture(...wide), brightness(20_000)]),
  ],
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
    "a color profile with a table that is cut short",
    inJpeg(withParts([["A2B0", join(table(3, 7919).subarray(0, 56), latin(token))]])),
  ],
  [
    "a color profile with more parts than any has",
    inJpeg(join(profile.subarray(0, 128), four(101), new Uint8Array(101 * 12))),
  ],
]
