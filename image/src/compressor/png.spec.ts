import { crc32, deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { isWholeStill } from "../converter/decodePng.ts"
import { encode, repack } from "../encode.ts"
import type { Pixels } from "../pixels.ts"
import { scale } from "../scale.ts"
import { compress, compressOrMend, type Image, type Tools } from "./compress.ts"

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

describe("the strengths of compression", () => {
  const tools: Tools = {
    encode,
    repack,
    isWhole: isWholeStill,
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

describe("a slightly damaged PNG that the browser shows", () => {
  const pixels = shadow()
  const whole = saved(pixels)
  /** The last four bytes of the packed pixels are a checksum. After them come the PNG's own. */
  const damaged = whole.slice()
  const end = whole.length - 12 - 4 - 4
  damaged.set([1, 2, 3, 4], end)
  const start = 8 + 25
  const name = start + 4
  const size = new DataView(whole.buffer).getUint32(start)
  new DataView(damaged.buffer).setUint32(
    name + 4 + size,
    crc32(damaged.subarray(name, name + 4 + size)),
  )
  const kind = { format: "png", lossless: true, palette: false } as const
  const tools: Tools = {
    encode,
    repack,
    isWhole: isWholeStill,
    scale: (part, to) => scale(part, [{ ...part, top: 0 }], to),
  }

  it("is written anew at every strength, and says so", async () => {
    for (const strength of ["light", "balanced", "strong"] as const) {
      // oxlint-disable-next-line no-await-in-loop
      const made = await compressOrMend({ kind, pixels, original: damaged }, { strength }, tools)
      expect(made).toMatchObject({ mended: true, kept: false, width: 600, height: 200 })
      // The new file is sound: it can be packed.
      // oxlint-disable-next-line no-await-in-loop
      await repack(new Uint8Array(await made.blob.arrayBuffer()))
    }
  })

  it("isn't mistaken for a lack of memory", async () => {
    const full: Tools = { ...tools, repack: () => Promise.reject(new RangeError("No memory.")) }
    const image = { kind, pixels, original: whole }
    await expect(compressOrMend(image, { strength: "light" }, full)).rejects.toThrow("No memory.")
  })

  it("doesn't change what happens to a sound one", async () => {
    const image = { kind, pixels, original: whole }
    const made = await compressOrMend(image, { strength: "light" }, tools)
    expect(made).toMatchObject({ kept: true })
    expect(made.mended).toBeUndefined()
  })
})
