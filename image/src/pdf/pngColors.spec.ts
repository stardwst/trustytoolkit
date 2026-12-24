import { describe, expect, it } from "@trustytoolkit/utils/test"

import { profileFor } from "../color.ts"
import { decodePng } from "../converter/decodePng.ts"
import { deflate, long, png as pngOf, type Header, type Part } from "./fixtures.ts"
import type { Bytes, Picture } from "./picture.ts"
import { readPng } from "./png.ts"

/** Four pixels in a row. */
const png = async (header: Partial<Header>, parts: Part[], rows: number[]): Promise<Bytes> =>
  pngOf({ width: 4, height: 1, ...header }, parts, await deflate(rows))

const colors = [
  [230, 40, 40],
  [40, 180, 90],
  [64, 64, 64],
  [250, 190, 40],
]

/** The same four colors, each stored in another way. */
const kinds: Record<string, (notes: Part[]) => Promise<Bytes>> = {
  "three colors": (notes) => png({ type: 2 }, notes, [0, ...colors.flat()]),
  "16 bits": (notes) =>
    png({ type: 2, bits: 16 }, notes, [0, ...colors.flat().flatMap((value) => [value, value])]),
  "a list of colors": (notes) =>
    png({ type: 3 }, [...notes, ["PLTE", colors.flat()]], [0, 0, 1, 2, 3]),
  "an opacity": (notes) =>
    png({ type: 6 }, notes, [0, ...colors.flatMap((color) => [...color, 255])]),
  // The rounds bring the first pixel, the third, and then the second and the last.
  interlacing: (notes) =>
    png(
      { type: 2, interlaced: 1 },
      notes,
      [[0], colors[0], [0], colors[2], [0], colors[1], colors[3]].flatMap((part) => part ?? []),
    ),
}

const displayP3 = [31270, 32900, 68000, 32000, 26500, 69000, 15000, 6000]

const notes: Record<string, () => Promise<Part[]>> = {
  nothing: async () => [],
  "a brightness curve": async () => [["gAMA", long(100_000)]],
  "a curve and primaries": async () => [
    ["gAMA", long(45_455)],
    ["cHRM", long(...displayP3)],
  ],
  "the number of a color space": async () => [["cICP", [12, 13, 0, 1]]],
  "an ICC profile": async () => {
    const profile = profileFor(12, 13, 0)
    if (profile === undefined || profile === "unknown") throw new Error("There is no profile.")
    return [["iCCP", [0x78, 0, 0, ...(await deflate(profile))]]]
  },
}

const channels = { gray: 1, rgb: 3, cmyk: 4, palette: 1 }

/** What a PDF reader finds: four pixels as 8 bits, and the profile that says what they mean. */
const shown = async (picture: Picture | undefined) => {
  if (picture === undefined) throw new Error("The PNG wasn't read.")
  const { color, bits, data } = picture
  const size = channels[color.space] * (bits / 8) * 4 + 1
  const stream = data.stream().pipeThrough(new DecompressionStream("deflate"))
  const row = [...new Uint8Array(await new Response(stream).arrayBuffer())]
  // The first row's neighbors above are all zero, so storing it as a difference changes nothing.
  expect(row).toHaveLength(size)
  expect([0, 2]).toContain(row[0])
  const values = row.slice(1).filter((_, at) => bits === 8 || at % 2 === 0)
  const pixels =
    color.space === "palette"
      ? values.flatMap((value) => [...color.palette.subarray(value * 3, value * 3 + 3)])
      : values
  return { pixels, profile: color.profile && [...color.profile.data] }
}

describe("the colors of a PNG in a PDF", () => {
  for (const [name, make] of Object.entries(notes)) {
    it(`are the same however it is stored, if it states ${name}`, async () => {
      const stated = await make()
      const [first, ...others] = await Promise.all(
        Object.values(kinds).map(async (kind) => shown(await readPng(await kind(stated)))),
      )
      for (const other of others) expect(other).toEqual(first)
      const { picture } = await decodePng(await kinds["three colors"]!(stated))
      expect(first?.pixels).toEqual([...picture.pixels].filter((_, at) => at % 4 !== 3))
      expect(first?.profile).toEqual(picture.profile && [...picture.profile])
    })
  }

  it("follow a brightness curve", async () => {
    const curve = await notes["a brightness curve"]!()
    const { pixels } = await shown(await readPng(await kinds["a list of colors"]!(curve)))
    // 255 * (64 / 255) ** (1 / 2.2)
    expect(pixels.slice(6, 9)).toEqual([136, 136, 136])
  })
})
