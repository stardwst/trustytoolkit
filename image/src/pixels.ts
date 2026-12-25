export type Size = { width: number; height: number }

/** Four bytes for each pixel: red, green, blue and how opaque it is. */
export type Pixels = Size & { data: Uint8ClampedArray<ArrayBuffer> }

/** Part of a picture, as high as a few of its rows. */
export type Strip = Pixels & { top: number }

/** The most pixels that libimagequant takes, so no larger PNG can get a list of colors. */
export const paletteArea = 16_777_216

/** iPhones refuse a canvas with more than 16 million pixels, so a picture passes through in parts. */
const area = 4_000_000

/** What each EXIF orientation does to a picture `w` wide and `h` high, as a canvas transform. */
const turns: Record<number, (w: number, h: number) => DOMMatrix2DInit> = {
  2: (w) => ({ a: -1, b: 0, c: 0, d: 1, e: w, f: 0 }),
  3: (w, h) => ({ a: -1, b: 0, c: 0, d: -1, e: w, f: h }),
  4: (_, h) => ({ a: 1, b: 0, c: 0, d: -1, e: 0, f: h }),
  5: () => ({ a: 0, b: 1, c: 1, d: 0, e: 0, f: 0 }),
  6: (_, h) => ({ a: 0, b: 1, c: -1, d: 0, e: h, f: 0 }),
  7: (w, h) => ({ a: 0, b: -1, c: -1, d: 0, e: h, f: w }),
  8: (w) => ({ a: 0, b: -1, c: 1, d: 0, e: 0, f: w }),
}

/** What to set on a canvas so that a picture drawn on it at this size comes out upright. */
export const turning = (orientation: number, { width, height }: Size): DOMMatrix2DInit =>
  turns[orientation]?.(width, height) ?? {}

/** A canvas for a whole picture. */
const canvasFor = ({ width, height }: Size) => {
  const canvas = new OffscreenCanvas(width, height)
  const brush = canvas.getContext("2d")
  if (brush === null) throw new Error("There is no canvas to work on the picture with.")
  // A device may take a canvas that is too big for it, and leave it empty without an error.
  const last = [width - 1, height - 1, 1, 1] as const
  brush.fillRect(...last)
  if (brush.getImageData(...last).data[3] !== 255) throw new Error("The canvas is too big.")
  brush.clearRect(...last)
  return { canvas, brush }
}

/** Turns a picture upright where the browser didn't. */
export const turn = (bitmap: ImageBitmap, orientation: number): ImageBitmap => {
  const { width, height } = bitmap
  const matrix = turns[orientation]?.(width, height)
  if (matrix === undefined) return bitmap
  const { canvas, brush } = canvasFor(
    orientation > 4 ? { width: height, height: width } : { width, height },
  )
  brush.setTransform(matrix)
  brush.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas.transferToImageBitmap()
}

/** Reads a decoded picture from top to bottom, holding only a part of it at a time. */
export const strips = function* (bitmap: ImageBitmap): Generator<Strip> {
  const { width, height } = bitmap
  const rows = Math.min(height, Math.max(1, Math.floor(area / width)))
  const canvas = new OffscreenCanvas(width, rows)
  const brush = canvas.getContext("2d", { willReadFrequently: true })
  if (brush === null) throw new Error("There is no canvas to read the picture with.")
  for (let top = 0; top < height; top += rows) {
    const part = Math.min(rows, height - top)
    brush.clearRect(0, 0, width, rows)
    brush.drawImage(bitmap, 0, -top)
    yield { top, width, height: part, data: brush.getImageData(0, 0, width, part).data }
  }
}

/** The same picture with other colors. Only a part of it is in memory once more. */
export const recolored = (
  bitmap: ImageBitmap,
  change: (pixels: Uint8ClampedArray) => void,
): ImageBitmap => {
  const { canvas, brush } = canvasFor(bitmap)
  for (const { data, width, height, top } of strips(bitmap)) {
    change(data)
    brush.putImageData(new ImageData(data, width, height), 0, top)
  }
  bitmap.close()
  return canvas.transferToImageBitmap()
}

export const pixelsOf = (bitmap: ImageBitmap): Pixels => {
  const { width, height } = bitmap
  const data = new Uint8ClampedArray(width * height * 4)
  for (const strip of strips(bitmap)) data.set(strip.data, strip.top * width * 4)
  return { width, height, data }
}
