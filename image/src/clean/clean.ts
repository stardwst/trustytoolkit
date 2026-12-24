import type { Format } from "../inspect.ts"
import type { Bytes } from "./bytes.ts"
import { splitJpeg } from "./formats/jpeg.ts"
import { splitPng } from "./formats/png.ts"
import { splitWebp } from "./formats/webp.ts"
import { rebuild } from "./rebuild.ts"

const splitters = { jpeg: splitJpeg, png: splitPng, webp: splitWebp }

/**
 * The same picture, bit for bit, in a file that says nothing else: not where and when it was taken,
 * with what, or whose screen its colors are for, and with no other picture or video in it. Colors, the
 * resolution and the way it is turned stay. The last is what browsers go by: a note that all of them
 * pass over isn't kept, such as a PNG's with a wrong checksum.
 *
 * `undefined` if not every byte can be accounted for, though the picture may still open. Such a file
 * can't be handed back, only what is made anew from its pixels.
 */
export const clean = async (bytes: Uint8Array, format: Format): Promise<Bytes | undefined> => {
  try {
    return (await rebuild(bytes, splitters[format])).bytes
  } catch {
    return undefined
  }
}
