import type { Format } from "./inspect.ts"
import { leveled, orientationIn, upright, type Orientation } from "./metadata.ts"
import { turn } from "./pixels.ts"

/** A decoded image. `orientation` says how it is still to be turned, as EXIF counts it. */
export type Decoded = { bitmap: ImageBitmap; orientation: Orientation }

/**
 * Whether a JPG came out empty. Safari's engine does that without an error to one that is cut short,
 * which would then be saved all black. A JPG has no transparency, so no pixel of it can be clear.
 */
const isEmpty = (bitmap: ImageBitmap): boolean => {
  const brush = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })
  if (brush === null) throw new Error("There is no canvas to look at the picture with.")
  const [right, bottom] = [bitmap.width - 1, bitmap.height - 1]
  const middle = [Math.floor(right / 2), Math.floor(bottom / 2)]
  const places = [[0, 0], [right, 0], middle, [0, bottom], [right, bottom]]
  return places.some(([x = 0, y = 0]) => {
    brush.clearRect(0, 0, 1, 1)
    brush.drawImage(bitmap, x, y, 1, 1, 0, 0, 1, 1)
    return brush.getImageData(0, 0, 1, 1).data[3] === 0
  })
}

/**
 * Decodes an image without turning it, which takes a canvas as large as the image is. All
 * browsers turn a JPG by themselves, but they differ for a PNG or WebP that says how it is turned. So
 * the browser isn't told, and turning is left to the caller.
 */
export const decodeAsStored = async (
  file: Blob,
  bytes: Uint8Array,
  format: Format,
  options?: ImageBitmapOptions,
): Promise<Decoded> => {
  const orientation = format === "jpeg" ? upright : orientationIn(bytes, format)
  const plain = format === "jpeg" || orientation === upright
  const bitmap = await createImageBitmap(plain ? file : new Blob([leveled(bytes, format)]), options)
  if (format === "jpeg" && isEmpty(bitmap)) {
    bitmap.close()
    throw new Error("The JPG is damaged.")
  }
  return { bitmap, orientation }
}

/** Decodes an image, and turns it upright. */
export const decode = async (
  file: Blob,
  bytes: Uint8Array,
  format: Format,
  options?: ImageBitmapOptions,
): Promise<ImageBitmap> => {
  const { bitmap, orientation } = await decodeAsStored(file, bytes, format, options)
  return turn(bitmap, orientation)
}
