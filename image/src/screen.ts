import type { Format } from "./inspect.ts"
import { isUsual } from "./profile.ts"
import { colorsOfPixels } from "./stated.ts"
import { toUsual, type Change } from "./usual.ts"

/** A PNG with one pixel, which says that it is sRGB. */
const sample =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAAAXNSR0IArs4c6QAAAAxJREFUeJxjOCGgBwACqgEHgiWa7gAAAABJRU5ErkJggg=="
const color = [200, 16, 46]

const check = async (): Promise<boolean> => {
  const bytes = Uint8Array.from(atob(sample), (letter) => letter.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([bytes]))
  const brush = new OffscreenCanvas(1, 1).getContext("2d")
  brush?.drawImage(bitmap, 0, 0)
  bitmap.close()
  const found = brush?.getImageData(0, 0, 1, 1).data
  return color.every((value, index) => Math.abs(value - (found?.[index] ?? 0)) < 3)
}

let kept: Promise<boolean> | undefined

/**
 * Whether the browser decodes a picture to the colors that it has. If the screen has a profile, Firefox
 * gives those that the screen needs to show it right, and a file made from them has other colors.
 */
export const keepsColors = (): Promise<boolean> => (kept ??= check())

/** How to decode a picture so that its colors stay. */
export type Care = {
  options?: ImageBitmapOptions
  /** What its pixels have to go through then. */
  change?: Change
  /** There is no way to keep them, so they still become those that the screen needs. */
  adjusted: boolean
}

export const careFor = async (bytes: Uint8Array<ArrayBuffer>, format: Format): Promise<Care> => {
  if (await keepsColors()) return { adjusted: false }
  // Firefox then leaves the numbers in the file as they are, which is right for sRGB alone.
  const options: ImageBitmapOptions = { colorSpaceConversion: "none" }
  if (await isUsual(bytes, format)) return { options, adjusted: false }
  const stated = await colorsOfPixels(bytes, format).catch(() => undefined)
  if (stated === undefined || stated.loss === "hdr") return { adjusted: true }
  // Browsers ignore what makes no sense for red, green and blue, such as a profile for print.
  if (!stated.profile && !stated.tone) return { options, adjusted: false }
  const change = toUsual(stated)
  return change ? { options, change, adjusted: false } : { adjusted: true }
}
