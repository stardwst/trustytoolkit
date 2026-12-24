import type { Format } from "./inspect.ts"
import { isUsual } from "./profile.ts"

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

/** How to decode a picture so that its colors stay, and whether they still become the screen's. */
export type Care = { options: ImageBitmapOptions | undefined; adjusted: boolean }

export const careFor = async (bytes: Uint8Array, format: Format): Promise<Care> => {
  if (await keepsColors()) return { options: undefined, adjusted: false }
  // Firefox then leaves the numbers in the file as they are, which is right for sRGB alone.
  return (await isUsual(bytes, format))
    ? { options: { colorSpaceConversion: "none" }, adjusted: false }
    : { options: undefined, adjusted: true }
}
