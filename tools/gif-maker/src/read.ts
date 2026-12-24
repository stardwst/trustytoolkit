import type { Pixels, Size, Strip } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"

import { compose, place } from "./compose.ts"
import type { Picture } from "./gif/animate.ts"
import type { Area } from "./gif/write.ts"
import type { Look } from "./jobs.ts"

/** iPhones refuse a canvas with more than 16 million pixels, so a picture passes through in parts. */
const most = 4_000_000

const canvasOf = ({ width, height }: Size) => {
  const canvas = new OffscreenCanvas(width, height)
  const brush = canvas.getContext("2d", { willReadFrequently: true })
  if (brush === null) throw new Error("There is no canvas to work on the picture with.")
  return { canvas, brush }
}

/** Reads a part of a decoded picture from top to bottom, holding only some rows at a time. */
const stripsOf = function* (bitmap: ImageBitmap, area: Area): Generator<Strip> {
  const { left, top, width, height } = area
  const rows = Math.min(height, Math.max(1, Math.floor(most / width)))
  const { brush } = canvasOf({ width, height: rows })
  for (let row = 0; row < height; row += rows) {
    const part = Math.min(rows, height - row)
    brush.clearRect(0, 0, width, rows)
    brush.drawImage(bitmap, -left, -top - row)
    yield { top: row, width, height: part, data: brush.getImageData(0, 0, width, part).data }
  }
}

const whole = ({ width, height }: Size): Area => ({ left: 0, top: 0, width, height })

/** Whether anything shows through a picture. */
export const isClear = (bitmap: ImageBitmap): boolean => {
  for (const { data } of stripsOf(bitmap, whole(bitmap))) {
    for (let at = 3; at < data.length; at += 4) if (data[at]! < 255) return true
  }
  return false
}

/** A part of a picture in its own size, which takes no scaling. */
const copied = (bitmap: ImageBitmap, area: Area): Pixels => {
  const { width, height } = area
  const data = new Uint8ClampedArray(width * height * 4)
  for (const strip of stripsOf(bitmap, area)) data.set(strip.data, strip.top * width * 4)
  return { width, height, data }
}

/** Puts a decoded picture into one of the GIF's size. */
export const pictureOf = (bitmap: ImageBitmap, { size, fitting, background }: Look): Picture => {
  const { from, to } = place(bitmap, size, fitting)
  const isSame = from.width === to.width && from.height === to.height
  const pixels = isSame ? copied(bitmap, from) : scale(from, stripsOf(bitmap, from), to)
  return compose(pixels, to, size, background)
}

/** Twice what the list shows, for a sharp screen. */
const small = 96

export const thumbnailOf = (bitmap: ImageBitmap): Promise<Blob> => {
  const share = Math.min(1, small / Math.max(bitmap.width, bitmap.height))
  const side = (length: number) => Math.max(1, Math.round(length * share))
  const { canvas, brush } = canvasOf({ width: side(bitmap.width), height: side(bitmap.height) })
  brush.imageSmoothingQuality = "high"
  brush.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: "image/png" })
}
