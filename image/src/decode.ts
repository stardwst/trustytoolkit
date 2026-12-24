import type { Format } from "./inspect.ts"
import { leveled, orientationIn, upright, type Orientation } from "./metadata.ts"
import { turn } from "./pixels.ts"

/** A decoded image. `orientation` says how it is still to be turned, as EXIF counts it. */
export type Decoded = { bitmap: ImageBitmap; orientation: Orientation }

/**
 * Decodes an image without turning it, which takes a canvas as large as the image is. All
 * browsers turn a JPG by themselves, but they differ for a PNG or WebP that says how it is turned. So
 * the browser isn't told, and turning is left to the caller.
 */
export const decodeAsStored = async (
  file: Blob,
  bytes: Uint8Array,
  format: Format,
): Promise<Decoded> => {
  const orientation = format === "jpeg" ? upright : orientationIn(bytes, format)
  const plain = format === "jpeg" || orientation === upright
  const bitmap = await createImageBitmap(plain ? file : new Blob([leveled(bytes, format)]))
  return { bitmap, orientation }
}

/** Decodes an image, and turns it upright. */
export const decode = async (
  file: Blob,
  bytes: Uint8Array,
  format: Format,
): Promise<ImageBitmap> => {
  const { bitmap, orientation } = await decodeAsStored(file, bytes, format)
  return turn(bitmap, orientation)
}
