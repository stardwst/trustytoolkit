import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import sharp from "sharp"
import { vi } from "vitest"

import { join } from "../clean/bytes.ts"
import { clean } from "../clean/clean.ts"
import * as make from "../clean/fixtures.ts"
import { gamma, profileFor, screenProfile, srgb, srgbPrimaries } from "../color.ts"
import { dress } from "../converter/jpeg.ts"
import { profileChunk } from "../converter/png.ts"
import { encode } from "../encode.ts"
import type { Format } from "../inspect.ts"
import type { Pixels } from "../pixels.ts"
import { colorsIn, withProfile } from "./colors.ts"
import { labOf } from "./lab.ts"

type Bytes = Uint8Array<ArrayBuffer>

// The real codecs. Only the addresses that the build gives their WebAssembly are swapped for it.
const wasm = vi.hoisted(() => async (path: string) => {
  const { readFileSync: read } = await import("node:fs")
  const { createRequire: from } = await import("node:module")
  return { default: read(from(import.meta.url).resolve(path)) }
})
vi.mock("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url", async () => {
  const { default: bytes } = await wasm("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm")
  return { default: `data:application/wasm;base64,${bytes.toString("base64")}` }
})
vi.mock("@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url", () =>
  wasm("@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm"),
)
vi.mock("libimagequant-wasm/wasm/libimagequant_wasm_bg.wasm?url", () =>
  wasm("libimagequant-wasm/wasm/libimagequant_wasm_bg.wasm"),
)
vi.mock("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm?url", async () => {
  const { default: bytes } = await wasm("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm")
  return { default: `data:application/wasm;base64,${bytes.toString("base64")}` }
})

const p3 = profileFor(12, 13, 0) as Bytes
const adobe = screenProfile(
  [
    [0.64, 0.33],
    [0.21, 0.71],
    [0.15, 0.06],
    [0.3127, 0.329],
  ],
  gamma(2.199),
)
const usual = screenProfile(srgbPrimaries, srgb)

const size = { width: 96, height: 64 }

/** Six flat colors, five of which ordinary screens can't show if the numbers stand for wide ones. */
const colors = [
  [255, 0, 0],
  [0, 255, 0],
  [20, 60, 240],
  [255, 140, 0],
  [0, 220, 200],
  [128, 128, 128],
]
const chart = (): Pixels => {
  const data = new Uint8ClampedArray(size.width * size.height * 4)
  for (let at = 0; at < data.length / 4; at += 1) {
    const [x, y] = [at % size.width, Math.floor(at / size.width)]
    data.set(colors[(x >> 5) + 3 * (y >> 5)]!, at * 4)
    data[at * 4 + 3] = 255
  }
  return { ...size, data }
}

const file = async (format: Format, profile?: Bytes): Promise<Bytes> => {
  const raw = sharp(chart().data, { raw: { ...size, channels: 4 } }).removeAlpha()
  const plain = await (
    format === "jpeg" ? raw.jpeg({ quality: 95, chromaSubsampling: "4:4:4" }) : raw.png()
  ).toBuffer()
  return profile ? withProfile(new Uint8Array(plain), format, profile) : new Uint8Array(plain)
}

/** Lab colors as the file's own profile states them, in the middle of each patch. */
const shown = async (bytes: Uint8Array): Promise<number[][]> => {
  const image = sharp(bytes, { failOn: "warning", ignoreIcc: true })
  const profile = Uint8Array.from((await image.metadata()).icc ?? usual)
  const raw = await image.removeAlpha().raw().toBuffer()
  return colors.map((_, index) => {
    const at = ((index % 3) * 32 + 16 + (Math.floor(index / 3) * 32 + 16) * size.width) * 3
    return labOf(profile, [...raw.subarray(at, at + 3)])
  })
}

/** How far apart the colors are at most. From 2 on, one can see it side by side. */
const apart = async (one: Uint8Array, other: Uint8Array): Promise<number> => {
  const [first, second] = await Promise.all([shown(one), shown(other)])
  return Math.max(
    ...first.map((lab, at) => Math.hypot(...lab.map((value, k) => value - second[at]![k]!))),
  )
}

describe("a picture with wide colors", () => {
  it.each([
    ["JPG in Display P3", "jpeg", p3],
    ["JPG in Adobe RGB", "jpeg", adobe],
    ["PNG in Display P3", "png", p3],
    ["PNG in Adobe RGB", "png", adobe],
  ] as const)("keeps them in a %s that is written anew", async (_, format, profile) => {
    const original = await file(format, profile)
    const { own, loss } = await colorsIn(original, format)
    expect(loss).toBeUndefined()
    const made = await encode(
      own!.pixels,
      format === "png"
        ? { format, colors: { count: 256, quality: 90, least: 50 } }
        : { format, quality: 85 },
    )
    const result = await withProfile(made!, format, own!.profile)
    expect(await apart(original, result)).toBeLessThan(2)
    // Without the profile, the same pixels are far off.
    expect(await apart(original, made!)).toBeGreaterThan(10)
  })
})

describe("a picture with the colors of ordinary screens", () => {
  it.each(["jpeg", "png"] as const)("is left to the browser as a %s", async (format) => {
    expect(await colorsIn(await file(format), format)).toEqual({})
    expect(await colorsIn(await file(format, usual), format)).toEqual({})
  })
})

const withPart = async (part: Uint8Array): Promise<Bytes> => {
  const png = await file("png")
  return new Uint8Array(
    await new Blob([png.subarray(0, 33), part as Bytes, png.subarray(33)]).arrayBuffer(),
  )
}

context("when colors can't be kept", () => {
  it("says so", async () => {
    const { pngChunk } = await import("../chunk.ts")
    const hdr = await withPart(pngChunk("cICP", Uint8Array.of(9, 16, 0, 1)))
    expect(await colorsIn(hdr, "png")).toEqual({ loss: "hdr" })
    const wide = await sharp(chart().data, { raw: { ...size, channels: 4 } })
      .withIccProfile("p3")
      .webp()
      .toBuffer()
    expect(await colorsIn(new Uint8Array(wide), "webp")).toEqual({ loss: "colors" })
  })

  it("leaves a picture to the browser that not every browser turns the same way", async () => {
    const note = make.exif({ orientation: 6 })
    const jpeg = await file("jpeg", p3)
    const withNotes = (...notes: Uint8Array[]) =>
      join(jpeg.subarray(0, 2), ...notes, jpeg.subarray(2))
    const turned = make.segment(0xe1, "Exif\0\0", note)
    expect((await colorsIn(withNotes(turned), "jpeg")).own?.pixels).toMatchObject({
      width: size.height,
      height: size.width,
    })
    // Firefox only goes by details that come before any others.
    const other = make.segment(0xe1, "http://ns.adobe.com/xap/1.0/\0")
    expect(await colorsIn(withNotes(other, turned), "jpeg")).toEqual({ loss: "colors" })

    // A note with a wrong sum still turns the picture here, but cleaning takes it out.
    const png = await file("png", p3)
    const wrong = make.pngChunk("eXIf", note)
    wrong[wrong.length - 1]! ^= 255
    const bytes = join(png.subarray(0, 33), wrong, png.subarray(33))
    const cleaned = await clean(bytes, "png")
    expect(await colorsIn(bytes, "png", cleaned)).toEqual({ loss: "colors" })
    expect((await colorsIn(png, "png", await clean(png, "png"))).own).toBeDefined()
  })

  it("leaves a file that is cut short to the browser", async () => {
    const jpeg = new Uint8Array(await dress(await file("jpeg"), { profile: p3 }).arrayBuffer())
    expect(await colorsIn(jpeg.slice(0, 900), "jpeg")).not.toHaveProperty("own")
    const png = await withPart(await profileChunk(p3))
    expect(await colorsIn(png.slice(0, -40), "png")).not.toHaveProperty("own")
  })
})
