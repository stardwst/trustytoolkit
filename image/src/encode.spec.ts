import { afterEach, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { encode, load } from "./encode.ts"
import type { Pixels } from "./pixels.ts"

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

describe("a browser without WebAssembly", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("doesn't stop the worker, but fails the picture that needs a codec", async () => {
    vi.stubGlobal("WebAssembly", undefined)
    expect(() => load(["jpeg", "webp", "png", "palette"])).not.toThrow()
    for (const format of ["jpeg", "webp"] as const) {
      // oxlint-disable-next-line no-await-in-loop
      await expect(encode(bands(8, 8), { format, quality: 75 })).rejects.toMatchObject({
        reason: "load",
      })
    }
  })
})

describe("a PNG with more pixels than a list of colors can be made for", () => {
  const colors = { count: 256, quality: 90, least: 50 }

  it("gets none from the encoder, which doesn't fail over it", async () => {
    await expect(encode(bands(4097, 4096), { format: "png", colors })).resolves.toBeUndefined()
    await expect(encode(bands(4096, 4096), { format: "png", colors })).resolves.toBeDefined()
  }, 30_000)
})
