import type { Format } from "./inspect.ts"
import { leveled, orientationIn, upright } from "./metadata.ts"
import { turn } from "./pixels.ts"

/**
 * Decodes an image, and turns it upright. All browsers do that for a JPG, but they differ for a PNG or
 * WebP that says how it is turned. So the browser isn't told, and the picture is turned here.
 */
export const decode = async (
  file: Blob,
  bytes: Uint8Array,
  format: Format,
): Promise<ImageBitmap> => {
  if (format === "jpeg") return createImageBitmap(file)
  const orientation = orientationIn(bytes, format)
  if (orientation === upright) return createImageBitmap(file)
  return turn(await createImageBitmap(new Blob([leveled(bytes, format)])), orientation)
}
