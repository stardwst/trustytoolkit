import { deflateSync, inflateSync } from "node:zlib"

import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { webpChunks } from "../inspect.ts"
import { four, join, latin, two, type Bytes } from "./bytes.ts"
import { clean, isVeiled } from "./clean.ts"
import * as make from "./fixtures.ts"
import { isWhole } from "./formats/png.ts"
import { cleanPhoto } from "./photo.ts"

const { isIn, pngChunk } = make

/** A made-up name of a person, as the bytes of colors. */
const token = "Zq7HiddenZq7Hidd"
const letter = (index: number): number => token.codePointAt(index % 16) ?? 0

type Picture = { width: number; height: number; interlaced?: boolean }

const guess = (filter: number, left: number, above: number, corner: number): number => {
  const near = [left, above, corner].map((value) => Math.abs(left + above - corner - value))
  const closest = [left, above, corner][near.indexOf(Math.min(...near))] ?? 0
  return [0, left, above, (left + above) >> 1, closest][filter] ?? 0
}

const passes = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

const sidesOf = ({ width, height, interlaced = false }: Picture) =>
  interlaced
    ? passes.map(([left, top, right, below]) => ({
        across: Math.max(0, Math.ceil((width - left) / right)),
        down: Math.max(0, Math.ceil((height - top) / below)),
      }))
    : [{ across: width, down: height }]

/** Saves pixels of `step` bytes, each row in another one of the five ways. */
const save = (picture: Picture, step: number, valueAt: (index: number) => number): Bytes => {
  const all: number[] = []
  let index = 0
  for (const { across, down } of sidesOf(picture)) {
    if (across === 0) continue
    let above = new Uint8Array(across * step)
    for (let y = 0; y < down; y += 1) {
      const start = index
      const row = Uint8Array.from({ length: across * step }, (_, at) => valueAt(start + at))
      index += row.length
      const filter = y % 5
      all.push(filter)
      for (const [at, byte] of row.entries()) {
        all.push(
          (byte - guess(filter, row[at - step] ?? 0, above[at] ?? 0, above[at - step] ?? 0)) & 255,
        )
      }
      above = row
    }
  }
  return new Uint8Array(deflateSync(Uint8Array.from(all)))
}

/** The bytes of all pixels, one after another. */
const read = (packed: Uint8Array, picture: Picture, step: number): number[] => {
  const data = inflateSync(packed)
  const all: number[] = []
  let at = 0
  for (const { across, down } of sidesOf(picture)) {
    if (across === 0) continue
    let above = new Uint8Array(across * step)
    for (let y = 0; y < down; y += 1) {
      const filter = data[at] ?? 0
      const row = new Uint8Array(across * step)
      for (let index = 0; index < row.length; index += 1) {
        row[index] =
          (data[at + 1 + index] ?? 0) +
          guess(filter, row[index - step] ?? 0, above[index] ?? 0, above[index - step] ?? 0)
      }
      at += row.length + 1
      all.push(...row)
      above = row
    }
  }
  return all
}

const partsOf = (file: Uint8Array, name: string): Uint8Array[] => {
  const bytes = Buffer.from(file)
  const found: Uint8Array[] = []
  let at = 8
  while (at < bytes.length) {
    const size = bytes.readUInt32BE(at)
    if (bytes.toString("latin1", at + 4, at + 8) === name) {
      found.push(bytes.subarray(at + 8, at + 8 + size))
    }
    at += 12 + size
  }
  return found
}

const file = (
  { width, height, interlaced = false }: Picture,
  [depth, type]: [number, number],
  ...parts: Bytes[]
): Bytes =>
  join(
    make.pngStart,
    pngChunk(
      "IHDR",
      four(width),
      four(height),
      Uint8Array.of(depth, type, 0, 0, interlaced ? 1 : 0),
    ),
    ...parts,
    pngChunk("IEND"),
  )

/** Every third pixel is see-through, and has letters for its color. */
const veiled = (index: number): number => {
  const clear = Math.floor(index / 4) % 3 === 0
  if (index % 4 === 3) return clear ? 0 : 200
  return clear ? letter(index) : (index * 7) & 255
}
const bare = (index: number): number => (Math.floor(index / 4) % 3 === 0 ? 0 : veiled(index))

afterEach(() => vi.unstubAllGlobals())

describe("colors under see-through parts of a PNG", () => {
  it.each([
    ["in rows", { width: 23, height: 17 }],
    ["in seven rounds", { width: 23, height: 17, interlaced: true }],
    ["in rounds of which some are empty", { width: 1, height: 9, interlaced: true }],
  ])("are gone, and no other pixel is changed, if it is saved %s", async (_, picture) => {
    const { bytes, removed } = await cleanPhoto(
      file(picture, [8, 6], pngChunk("IDAT", save(picture, 4, veiled))),
    )
    const pixels = read(partsOf(bytes, "IDAT")[0] ?? new Uint8Array(), picture, 4)
    expect(pixels).toEqual(
      Array.from({ length: picture.width * picture.height * 4 }, (__, index) => bare(index)),
    )
    expect(isIn(Uint8Array.from(pixels), "Zq7")).toBe(false)
    expect(removed).toEqual([{ kind: "hidden" }])
    expect((await cleanPhoto(bytes)).removed).toEqual([])
  })

  it("leaves a picture alone that has none", async () => {
    const picture = { width: 23, height: 17 }
    const before = file(picture, [8, 6], pngChunk("IDAT", save(picture, 4, bare)))
    const { bytes, removed } = await cleanPhoto(before)
    expect(removed).toEqual([])
    expect(bytes).toEqual(before)
  })

  it("are gone from each picture of an animation", async () => {
    const [whole, part] = [
      { width: 12, height: 8 },
      { width: 5, height: 4 },
    ]
    const frame = (count: number, { width, height }: Picture) =>
      pngChunk(
        "fcTL",
        ...[count, width, height, 0, 0].map(four),
        two(1),
        two(10),
        Uint8Array.of(0, 0),
      )
    const { bytes } = await cleanPhoto(
      file(
        whole,
        [8, 6],
        pngChunk("acTL", four(2), four(0)),
        frame(0, whole),
        pngChunk("IDAT", save(whole, 4, bare)),
        frame(1, part),
        pngChunk("fdAT", four(2), save(part, 4, veiled)),
      ),
    )
    const [data = new Uint8Array()] = partsOf(bytes, "fdAT")
    expect(read(data.subarray(4), part, 4)).toEqual(Array.from({ length: 80 }, (_, at) => bare(at)))
    expect([...data.subarray(0, 4)]).toEqual([0, 0, 0, 2])
  })

  it("are gone from the bits behind the last pixel of a row", async () => {
    const [picture, row] = [
      { width: 3, height: 5 },
      { width: 1, height: 5 },
    ]
    // Two bits for each of three pixels, and two more.
    const before = file(
      picture,
      [2, 0],
      pngChunk(
        "IDAT",
        save(row, 1, () => 0b01101111),
      ),
    )
    const { bytes } = await cleanPhoto(before)
    const [data = new Uint8Array()] = partsOf(bytes, "IDAT")
    expect(read(data, row, 1)).toEqual(Array.from({ length: 5 }, () => 0b01101100))
  })

  context("when there isn't enough room to write it anew", () => {
    it("isn't handed back, and the reason is the device", async () => {
      const picture = { width: 23, height: 17 }
      const before = file(picture, [8, 6], pngChunk("IDAT", save(picture, 4, veiled)))
      const full = vi.fn(() => {
        throw new RangeError("Array buffer allocation failed")
      })
      vi.stubGlobal("CompressionStream", full)
      await expect(cleanPhoto(before)).rejects.toMatchObject({ problem: "device" })
      await expect(clean(before, "png")).rejects.toMatchObject({ reason: "device" })
    })
  })
})

describe("the pixels of a PNG", () => {
  const picture = { width: 23, height: 17 }
  const pixels = save(picture, 3, (index) => index & 255)
  const withPixels = (data: Uint8Array) => file(picture, [8, 2], pngChunk("IDAT", data))
  const wrongWay = new Uint8Array(inflateSync(pixels))
  wrongWay[70 * 3] = 5

  it("are whole if their sum fits", async () => {
    expect(await isWhole(withPixels(pixels))).toBe(true)
    expect(await isWhole(withPixels(join(pixels, latin("more"))))).toBe(true)
  })

  it.each([
    ["their sum is missing", withPixels(pixels.subarray(0, -4))],
    ["their sum is wrong", withPixels(join(pixels.subarray(0, -4), latin("Zq7H")))],
    ["some are missing", withPixels(pixels.subarray(0, 200))],
    ["a row is saved in a way that there isn't", withPixels(new Uint8Array(deflateSync(wrongWay)))],
    ["the file is cut off", withPixels(pixels).subarray(0, -30)],
  ])("aren't if %s, and then nothing is handed back", async (_, bytes) => {
    expect(await isWhole(bytes)).toBe(false)
    await expect(cleanPhoto(bytes)).rejects.toThrow("damaged")
    await expect(clean(bytes, "png")).rejects.toMatchObject({ reason: "metadata" })
  })
})

describe("a WebP that is partly see-through", () => {
  it("is told by its header, as colors can still be under it", async () => {
    expect(isVeiled(make.transparent, "webp")).toBe(true)
    expect((await cleanPhoto(make.transparent)).kept.veiled).toBe(true)
    const pixels = [...webpChunks(make.transparent)].find(({ name }) => name === "VP8 ")
    const solid = make.webpFile(make.webpChunk("VP8 ", pixels?.data ?? ""))
    expect(isVeiled(solid, "webp")).toBe(false)
    expect((await cleanPhoto(solid)).kept.veiled).toBe(false)
    expect(isVeiled(make.png(), "png")).toBe(false)
  })
})
