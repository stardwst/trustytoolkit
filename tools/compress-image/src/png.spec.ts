import { crc32, deflateSync, inflateSync } from "node:zlib"

import { encode, repack } from "@trustytoolkit/image/encode"
import { pngChunks } from "@trustytoolkit/image/inspect"
import type { Pixels } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { compress, type Image, type Tools } from "./compress.ts"
import { isPackable } from "./packable.ts"

// The real codecs. Only the addresses that the build gives their WebAssembly are swapped for it.
const wasm = vi.hoisted(() => async (path: string) => {
  const { readFileSync: read } = await import("node:fs")
  const { createRequire: from } = await import("node:module")
  return { default: read(from(import.meta.url).resolve(path)) }
})
vi.mock("@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url", () =>
  wasm("@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm"),
)
vi.mock("libimagequant-wasm/wasm/libimagequant_wasm_bg.wasm?url", () =>
  wasm("libimagequant-wasm/wasm/libimagequant_wasm_bg.wasm"),
)

/** Half a soft shadow on a transparent ground: smooth, with so few colors that it packs well as it is. */
const shadow = (): Pixels => {
  const [width, height] = [600, 200]
  const data = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    const radius = Math.hypot(((at / 4) % width) - 300, Math.floor(at / 4 / width))
    data.set([20, 30, 60, Math.floor(Math.min(255, Math.max(0, 255 - (radius - 80) * 1.6)))], at)
  }
  return { width, height, data }
}

const chunk = (name: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(name), data])
  const whole = Buffer.alloc(body.length + 8)
  whole.writeUInt32BE(data.length)
  body.copy(whole, 4)
  whole.writeUInt32BE(crc32(body), body.length + 4)
  return whole
}

/** A PNG as programs commonly write one, which packing more tightly still shrinks a lot. */
const saved = ({ width, height, data }: Pixels): Image["original"] => {
  const rows = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  }
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 6, 0, 0, 0])
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  return new Uint8Array(
    Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows, { level: 4 })),
      chunk("IEND", new Uint8Array()),
    ]),
  )
}

const numbersOf: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

const guess = (filter: number, left: number, above: number, corner: number): number => {
  const near = [left, above, corner].map((value) => Math.abs(left + above - corner - value))
  const closest = [left, above, corner][near.indexOf(Math.min(...near))] ?? 0
  return [0, left, above, (left + above) >> 1, closest][filter] ?? 0
}

/** What a PNG shows by the format's rules, as red, green, blue and opacity of up to 65535 each. */
const shownBy = (bytes: Uint8Array): string[] => {
  const chunks = [...pngChunks(bytes)]
  const dataOf = (name: string) =>
    Buffer.concat(chunks.filter((one) => one.name === name).map(({ data }) => data))
  const header = dataOf("IHDR")
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)]
  const [depth = 0, type = 0] = header.subarray(8)
  const [count, rows] = [numbersOf[type] ?? 0, inflateSync(dataOf("IDAT"))]
  const [list, seeThrough] = [dataOf("PLTE"), dataOf("tRNS")]
  const step = Math.max(1, (count * depth) / 8)
  const size = Math.ceil((width * count * depth) / 8)
  const shown: string[] = []
  let above = new Uint8Array(size)
  for (let y = 0; y < height; y += 1) {
    const [filter = 0, ...line] = rows.subarray(y * (size + 1), (y + 1) * (size + 1))
    for (let at = 0; at < size; at += 1) {
      const by = guess(filter, line[at - step] ?? 0, above[at] ?? 0, above[at - step] ?? 0)
      line[at] = ((line[at] ?? 0) + by) & 255
    }
    above = Uint8Array.from(line)
    const read = (index: number): number => {
      if (depth === 16) return Buffer.from(line).readUInt16BE(index * 2)
      const bit = index * depth
      return ((line[bit >> 3] ?? 0) >> (8 - depth - (bit & 7))) & (2 ** depth - 1)
    }
    for (let x = 0; x < width; x += 1) {
      const own = Array.from({ length: count }, (_, index) => read(x * count + index))
      const isClear =
        type < 3 &&
        seeThrough.length > 0 &&
        own.every((v, i) => v === seeThrough.readUInt16BE(i * 2))
      const scaled = own.map((value) => (value * 65_535) / (2 ** depth - 1))
      const color = own[0] ?? 0
      const [red = 0, green = 0, blue = 0, opacity = 0] =
        type === 3
          ? [...list.subarray(color * 3, color * 3 + 3), seeThrough[color] ?? 255].map(
              (v) => v * 257,
            )
          : [
              ...(type % 4 === 0 ? [scaled[0], scaled[0], scaled[0]] : scaled.slice(0, 3)),
              isClear ? 0 : type > 3 ? scaled.at(-1) : 65_535,
            ]
      shown.push(opacity === 0 ? "clear" : [red, green, blue, opacity].join(" "))
    }
  }
  return shown
}

/** A picture of 64 x 8 in one of the ways to save colors, where some pixels have the see-through one. */
const withClear = (type: number, depth: number, clear: number, few: boolean): Uint8Array => {
  const [width, height, count] = [64, 8, numbersOf[type] ?? 0]
  const most = 2 ** depth - 1
  const size = (width * count * depth) / 8
  const rows = Buffer.alloc((size + 1) * height)
  for (let index = 0; index < width * height * count; index += 1) {
    const pixel = Math.floor(index / count)
    const other = few ? (pixel % 2) * most : (pixel * 0x1357 + (index % count) * 0x2222) & most
    const value = pixel % 5 === 0 ? clear : other
    const [y, bit] = [Math.floor(pixel / width), (index % (width * count)) * depth]
    const at = y * (size + 1) + 1 + (bit >> 3)
    if (depth === 16) rows.writeUInt16BE(value, at)
    else rows[at] = (rows[at] ?? 0) | (value << (8 - depth - (bit & 7)))
  }
  const header = Buffer.from([0, 0, 0, width, 0, 0, 0, height, depth, type, 0, 0, 0])
  const colors = Uint8Array.from({ length: (most + 1) * 3 }, (_, at) => (at * 83) & 255)
  const one = Buffer.alloc(count * 2)
  for (let index = 0; index < count; index += 1) one.writeUInt16BE(clear, index * 2)
  const list = Uint8Array.from({ length: clear + 1 }, (_, at) => (at === clear ? 0 : 255))
  return new Uint8Array(
    Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      chunk("IHDR", header),
      ...(type === 3 ? [chunk("PLTE", colors)] : []),
      chunk("tRNS", type === 3 ? list : one),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", new Uint8Array()),
    ]),
  )
}

const saves: [type: number, depth: number][] = [
  ...[1, 2, 4, 8, 16].map((depth): [number, number] => [0, depth]),
  ...[8, 16].map((depth): [number, number] => [2, depth]),
  ...[1, 2, 4, 8].map((depth): [number, number] => [3, depth]),
]

describe("a PNG with a see-through color, packed more tightly", () => {
  it.each(saves)(
    "of type %i with %i bits shows the same",
    { timeout: 30_000 },
    async (type, depth) => {
      const most = 2 ** depth - 1
      const values = new Set([0, 1, most >> 1, most, 0x1111 & most, 0x2550 & most, 0xff & most])
      for (const clear of values) {
        for (const few of [true, false]) {
          const bytes = new Uint8Array(withClear(type, depth, clear, few))
          const before = shownBy(bytes)
          expect(before).toContain("clear")
          // oxlint-disable-next-line no-await-in-loop
          const after = isPackable(bytes) ? await repack(bytes) : bytes
          expect(shownBy(after), `${clear}, ${few ? "few" : "many"} colors`).toEqual(before)
        }
      }
    },
  )
})

describe("the strengths of compression", () => {
  const tools: Tools = {
    encode,
    repack,
    scale: (pixels, size) => scale(pixels, [{ ...pixels, top: 0 }], size),
  }

  context("when a PNG packs better with all its colors than with a list of them", () => {
    // The codecs take a second of computing, and many times that on a busy machine.
    it(
      "never gives a larger file for a stronger one, nor loses pixels for nothing",
      { timeout: 30_000 },
      async () => {
        const pixels = shadow()
        const image: Image = {
          kind: { format: "png", lossless: true, palette: false },
          pixels,
          original: saved(pixels),
        }
        const [light, balanced, strong] = await Promise.all(
          (["light", "balanced", "strong"] as const).map((strength) =>
            compress(image, { strength }, tools),
          ),
        )
        expect(balanced!.blob.size).toBeLessThanOrEqual(light!.blob.size)
        expect(strong!.blob.size).toBeLessThanOrEqual(balanced!.blob.size)
        expect([balanced!.kept, strong!.kept]).toEqual([true, true])
        expect(light!.blob.size).toBeLessThan(image.original.length)
      },
    )
  })
})
