import type { Pixels, Size } from "@trustytoolkit/image/pixels"

import type { Area } from "./frame.ts"

/** iPhones refuse a canvas with more than 16 million pixels, so a picture passes through in parts. */
const most = 4_000_000

const canvasOf = ({ width, height }: Size, options?: CanvasRenderingContext2DSettings) => {
  const canvas = new OffscreenCanvas(width, height)
  const brush = canvas.getContext("2d", options)
  if (brush === null) throw new Error("There is no canvas to work on the picture with.")
  return { canvas, brush }
}

/** Reads a part of a decoded picture. */
export const cut = (bitmap: ImageBitmap, { left, top, width, height }: Area): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4)
  const rows = Math.min(height, Math.max(1, Math.floor(most / width)))
  const { brush } = canvasOf({ width, height: rows }, { willReadFrequently: true })
  for (let row = 0; row < height; row += rows) {
    const part = Math.min(rows, height - row)
    brush.clearRect(0, 0, width, rows)
    brush.drawImage(bitmap, -left, -top - row)
    data.set(brush.getImageData(0, 0, width, part).data, row * width * 4)
  }
  return { width, height, data }
}

/** Enough for a wide page on a sharp screen. */
const longest = 1600

const scaled = (picture: Size, share: number): Size => ({
  width: Math.max(1, Math.round(picture.width * share)),
  height: Math.max(1, Math.round(picture.height * share)),
})

/** A copy to show on the page, so that a large photo isn't in memory there as well. */
export const shrink = (bitmap: ImageBitmap): ImageBitmap => {
  const share = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
  // In two steps, as some browsers skip pixels when they make a picture much smaller at once.
  const between = canvasOf(scaled(bitmap, Math.min(1, share * 2)))
  between.brush.imageSmoothingQuality = "high"
  between.brush.drawImage(bitmap, 0, 0, between.canvas.width, between.canvas.height)
  if (share === 1) return between.canvas.transferToImageBitmap()
  const { canvas, brush } = canvasOf(scaled(bitmap, share))
  brush.imageSmoothingQuality = "high"
  brush.drawImage(between.canvas, 0, 0, canvas.width, canvas.height)
  return canvas.transferToImageBitmap()
}
