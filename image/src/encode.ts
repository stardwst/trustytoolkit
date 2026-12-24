import createJpeg from "@jsquash/jpeg/codec/enc/mozjpeg_enc.js"
import jpegUrl from "@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url"
import { defaultOptions as jpegDefaults } from "@jsquash/jpeg/meta.js"
import startPng, { optimise, optimise_raw } from "@jsquash/oxipng/codec/pkg/squoosh_oxipng.js"
import pngUrl from "@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url"
import createWebp from "@jsquash/webp/codec/enc/webp_enc_simd.js"
import webpUrl from "@jsquash/webp/codec/enc/webp_enc_simd.wasm?url"
import { defaultOptions as webpDefaults } from "@jsquash/webp/meta.js"
import startPalette, {
  encode_palette_to_png,
  ImageQuantizer,
} from "libimagequant-wasm/wasm/libimagequant_wasm.js"
import paletteUrl from "libimagequant-wasm/wasm/libimagequant_wasm_bg.wasm?url"

import { MakeError } from "./failure.ts"
import { paletteArea, type Pixels } from "./pixels.ts"

type Bytes = Uint8Array<ArrayBuffer>

/** How to write a picture. Quality goes from 0 to 100. */
export type Recipe =
  /**
   * `chroma` is how many pixels share a color, across as well as down. Without it, each has its own
   * from a quality of 90, and shares it below.
   */
  | { format: "jpeg"; quality: number; chroma?: 1 | 2 }
  | { format: "webp"; quality: number | "lossless" }
  /** Without `colors`, a PNG is exact. With it, a palette of that many has to reach `least`. */
  | { format: "png"; colors?: { count: number; quality: number; least: number } }

/** A codec that Emscripten built. Its package's types lean on others that it doesn't bring. */
type Encoder<Options> = {
  encode: (
    data: Uint8ClampedArray<ArrayBuffer>,
    width: number,
    height: number,
    options: Options,
  ) => Bytes | null
}

/** Loads a codec when it is first asked for, and again after that has failed. */
const once = <Loaded>(start: () => Promise<Loaded>): (() => Promise<Loaded>) => {
  let loaded: Promise<Loaded> | undefined
  // Without WebAssembly, some fail before they have a promise to say so with.
  const begin = async () => start()
  return () =>
    (loaded ??= begin().catch((error: unknown) => {
      loaded = undefined
      // Running out of memory is no fault of the connection.
      throw error instanceof RangeError ? error : new MakeError("load")
    }))
}

const jpeg = once<Encoder<typeof jpegDefaults>>(() =>
  createJpeg({ noInitialRun: true, locateFile: () => jpegUrl }),
)
const webp = once<Encoder<typeof webpDefaults>>(() =>
  createWebp({ noInitialRun: true, locateFile: () => webpUrl }),
)
const png = once(() => startPng(pngUrl))
const palette = once(() => startPalette({ module_or_path: paletteUrl }))

const codecs = { jpeg, webp, png, palette }

/** `png` writes PNGs, and `palette` picks the colors of one that gets fewer. */
export type Codec = keyof typeof codecs

/**
 * Starts loading what a tool may need, in this order. Call it when the worker starts and before each
 * picture, so that what the page asks the server for says nothing about the files. One that doesn't
 * come is reported by the picture that needs it, and asked for again by the next call.
 */
export const load = (names: readonly Codec[]): void =>
  names.forEach((name) => void codecs[name]().catch(() => {}))

/** Level 3 and up takes three times as long and saves nothing more on photos or screenshots. */
const level = 2

/** Packs a PNG more tightly without changing a pixel. */
export const repack = async (bytes: Bytes): Promise<Bytes> => {
  await png()
  return new Uint8Array(optimise(bytes, level, false, true))
}

const reduce = async (
  { data, width, height }: Pixels,
  { count, quality, least }: { count: number; quality: number; least: number },
): Promise<Bytes | undefined> => {
  if (width * height > paletteArea) return undefined
  await palette()
  const quantizer = new ImageQuantizer()
  try {
    quantizer.setSpeed(4)
    quantizer.setMaxColors(count)
    quantizer.setQuality(0, quality)
    const result = quantizer.quantizeImage(data, width, height)
    try {
      if (result.getQuantizationQuality() * 100 < least) return undefined
      result.setDithering(1)
      const indices = result.getPaletteIndices(data, width, height)
      return await repack(encode_palette_to_png(indices, result.getPalette(), width, height))
    } finally {
      result.free()
    }
  } finally {
    quantizer.free()
  }
}

/**
 * Writes a picture. `undefined` if a PNG can't have so few colors: it would lose too much, or has
 * more than `paletteArea` pixels.
 */
export const encode = async (pixels: Pixels, recipe: Recipe): Promise<Bytes | undefined> => {
  const { data, width, height } = pixels
  switch (recipe.format) {
    case "jpeg": {
      const { quality, chroma } = recipe
      const options = {
        ...jpegDefaults,
        quality,
        ...(chroma !== undefined && { auto_subsample: false, chroma_subsample: chroma }),
      }
      const result = (await jpeg()).encode(data, width, height, options)
      if (result === null) throw new Error("The JPG couldn't be written.")
      return result
    }
    case "webp": {
      const lossless = recipe.quality === "lossless"
      const quality = lossless ? 75 : Number(recipe.quality)
      const options = { ...webpDefaults, quality, lossless: Number(lossless) }
      const result = (await webp()).encode(data, width, height, options)
      if (result === null) throw new Error("The WebP couldn't be written.")
      return result
    }
    case "png": {
      if (recipe.colors) return reduce(pixels, recipe.colors)
      await png()
      return new Uint8Array(optimise_raw(data, width, height, level, false, true))
    }
  }
}
