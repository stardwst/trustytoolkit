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
