import type { Format } from "./inspect.ts"
import { leveled, orientationIn, upright, type Orientation } from "./metadata.ts"
import { recolored, turn } from "./pixels.ts"
import { careFor } from "./screen.ts"

/** A decoded image. */
export type Decoded = {
  bitmap: ImageBitmap
  /** How it is still to be turned, as EXIF counts it. */
  orientation: Orientation
  /** Whether Firefox fitted its colors to the screen, and there was no way around that. */
  adjusted: boolean
}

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
 *
 * The colors are those of the picture, also where Firefox would fit them to the screen.
 */
export const decodeAsStored = async (
  file: Blob,
  bytes: Uint8Array<ArrayBuffer>,
  format: Format,
): Promise<Decoded> => {
  const { options, change, adjusted } = await careFor(bytes, format)
  const orientation = format === "jpeg" ? upright : orientationIn(bytes, format)
  const plain = format === "jpeg" || orientation === upright
  const bitmap = await createImageBitmap(plain ? file : new Blob([leveled(bytes, format)]), options)
  if (format === "jpeg" && isEmpty(bitmap)) {
    bitmap.close()
    throw new Error("The JPG is damaged.")
  }
  return { bitmap: change ? recolored(bitmap, change) : bitmap, orientation, adjusted }
}

/** Decodes an image, and turns it upright. */
export const decode = async (
  file: Blob,
  bytes: Uint8Array<ArrayBuffer>,
  format: Format,
): Promise<Pick<Decoded, "bitmap" | "adjusted">> => {
  const { bitmap, orientation, adjusted } = await decodeAsStored(file, bytes, format)
  return { bitmap: turn(bitmap, orientation), adjusted }
}
