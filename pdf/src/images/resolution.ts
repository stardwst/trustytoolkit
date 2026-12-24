import { pngChunk } from "@trustytoolkit/image/chunk"

import type { Format } from "./settings.ts"

export type Quality = "normal" | "high"

/** Dots per inch. Text is easy to read at 150, and 300 is what print shops ask for. */
export const resolutions: Record<Quality, number> = { normal: 150, high: 300 }

/** Points per inch, which is how PDFs measure. */
const points = 72
/** Beyond this, phones run out of memory or hand back an empty picture. */
const mostPixels = 16_000_000
const longestSide = 16_000

type Size = { width: number; height: number }

/**
 * How much to enlarge a page, given its size in points. `reduced` tells that the page is so big
 * that it gets fewer dots per inch than asked for.
 */
export const scaleFor = (
  { width, height }: Size,
  quality: Quality,
): { scale: number; reduced: boolean } => {
  const wanted = resolutions[quality] / points
  const most = Math.min(
    Math.sqrt(mostPixels / (width * height)),
    longestSide / Math.max(width, height),
  )
  return { scale: Math.min(wanted, most), reduced: most < wanted }
}

/** Where the JFIF header keeps the unit of the density, and then the density itself, twice. */
const unitAt = 13
const perInch = 1

const inJpeg = (jpeg: Uint8Array<ArrayBuffer>, resolution: number): Uint8Array<ArrayBuffer> => {
  const isJfif = String.fromCharCode(...jpeg.subarray(6, 10)) === "JFIF"
  if (!isJfif) return jpeg
  const noted = jpeg.slice()
  const density = [resolution >> 8, resolution & 0xff]
  noted.set([perInch, ...density, ...density], unitAt)
  return noted
}

/** Where a PNG's first part ends, which says how large the image is. */
const headerEnd = 33
const inchesPerMeter = 1 / 0.0254

const inPng = (png: Uint8Array<ArrayBuffer>, resolution: number): Uint8Array<ArrayBuffer> => {
  const density = new DataView(new ArrayBuffer(9))
  const perMeter = Math.round(resolution * inchesPerMeter)
  density.setUint32(0, perMeter)
  density.setUint32(4, perMeter)
  // Meters, and not only the shape of a dot.
  density.setUint8(8, 1)
  const part = pngChunk("pHYs", new Uint8Array(density.buffer))
  const noted = new Uint8Array(png.length + part.length)
  noted.set(png.subarray(0, headerEnd))
  noted.set(part, headerEnd)
  noted.set(png.subarray(headerEnd), headerEnd + part.length)
  return noted
}

/** Notes the resolution in an image, so that it prints at the size of its page. */
export const withResolution = (
  image: Uint8Array<ArrayBuffer>,
  format: Format,
  resolution: number,
): Uint8Array<ArrayBuffer> => (format === "jpg" ? inJpeg : inPng)(image, resolution)
