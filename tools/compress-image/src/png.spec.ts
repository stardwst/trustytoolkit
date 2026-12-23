import { crc32, deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { compress, type Image, type Tools } from "./compress.ts"
import { encode, repack } from "./image/encode.ts"
import type { Pixels } from "./image/pixels.ts"
import { scale } from "./image/scale.ts"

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

/** Bands of a few colors, which pack quickly however many pixels there are. */
const bands = (width: number, height: number): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4)
  const colors = [0xff2040c0, 0xffe0e0e0, 0xff208040, 0xff303030]
  const words = new Uint32Array(data.buffer)
  for (let y = 0; y < height; y += 1) {
    words.fill(colors[(y >> 6) % colors.length]!, y * width, (y + 1) * width)
  }
  return { width, height, data }
}

describe("a PNG with more pixels than a list of colors can be made for", () => {
  const colors = { count: 256, quality: 90, least: 50 }

  it("gets none from the encoder, which doesn't fail over it", async () => {
    await expect(encode(bands(4097, 4096), { format: "png", colors })).resolves.toBeUndefined()
    await expect(encode(bands(4096, 4096), { format: "png", colors })).resolves.toBeDefined()
  }, 30_000)
})

/** A soft shadow on a transparent ground: smooth, with so few colors that it packs well as it is. */
const shadow = (): Pixels => {
  const [width, height] = [600, 400]
  const data = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    const radius = Math.hypot(((at / 4) % width) - 300, Math.floor(at / 4 / width) - 200)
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

describe("the strengths of compression", () => {
  const tools: Tools = {
    encode,
    repack,
    scale: (pixels, size) => scale(pixels, [{ ...pixels, top: 0 }], size),
  }

  context("when a PNG packs better with all its colors than with a list of them", () => {
    it("never gives a larger file for a stronger one, nor loses pixels for nothing", async () => {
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
    })
  })
})
