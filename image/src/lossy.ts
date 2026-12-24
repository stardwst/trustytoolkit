import type { encode as write } from "./encode.ts"
import type { Pixels } from "./pixels.ts"

/**
 * The first is high enough that saving the image once more can't be seen. The others are for one
 * that came with a low quality, as a high one would only make the file large.
 */
const qualities = [90, 80, 70]

export const written = <Bytes>(bytes: Bytes | undefined): Bytes => {
  if (bytes === undefined) throw new Error("The picture couldn't be written.")
  return bytes
}

/** Writes a JPG or a WebP with a loss that is hard to see, in at most so many bytes if it can. */
export const writeLossy = async (
  pixels: Pixels,
  { format, most }: { format: "jpeg" | "webp"; most: number },
  { encode }: { encode: typeof write },
  [quality = 90, ...lower]: readonly number[] = qualities,
): Promise<Uint8Array<ArrayBuffer>> => {
  const bytes = written(await encode(pixels, { format, quality }))
  return bytes.length > most && lower.length > 0
    ? writeLossy(pixels, { format, most }, { encode }, lower)
    : bytes
}
