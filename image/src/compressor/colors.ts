import { lookOf } from "../clean/exif.ts"
import { plain } from "../clean/profile.ts"
import { decodeJpeg } from "../converter/decodeJpeg.ts"
import { decodePng } from "../converter/decodePng.ts"
import { dress } from "../converter/jpeg.ts"
import { isUsual } from "../converter/onScreen.ts"
import type { Picture } from "../converter/picture.ts"
import { profileChunk } from "../converter/png.ts"
import { colorsOf } from "../converter/pngColors.ts"
import { Refusal } from "../converter/protocol.ts"
import { pngChunks, webpChunks, type Format } from "../inspect.ts"
import { jpegSegments } from "../jpeg.ts"
import { orientationIn } from "../metadata.ts"
import { readJpeg } from "../pdf/jpeg.ts"
import type { Pixels } from "../pixels.ts"

type Bytes = Uint8Array<ArrayBuffer>

/** What the new file has less of than the original, unless that is handed back. */
export type Loss = "hdr" | "colors"

/** A picture in the numbers of its file, and what they stand for. */
type Own = { pixels: Pixels; profile: Bytes }

export type Colors = { own?: Own; loss?: Loss }

/** `undefined` stands for the colors of ordinary screens. */
const stated = async (
  bytes: Bytes,
  format: Format,
): Promise<{ profile?: Uint8Array; loss?: Loss }> => {
  if (format === "jpeg") {
    const color = readJpeg(bytes)?.color
    return color && "profile" in color ? { profile: color.profile?.data } : {}
  }
  if (format === "webp") {
    return { profile: [...webpChunks(bytes)].find(({ name }) => name === "ICCP")?.data }
  }
  const chunks = [...pngChunks(bytes)]
  const { profile, losses } = await colorsOf(
    (name) => chunks.find((chunk) => chunk.name === name)?.data,
    bytes[25] === 0 || bytes[25] === 4,
  )
  return { profile, loss: losses.find((loss) => loss === "hdr" || loss === "colors") }
}

const read = async (bytes: Bytes, format: Format): Promise<Picture | undefined> => {
  if (format === "webp") return undefined
  try {
    const { picture } = await (format === "jpeg" ? decodeJpeg(bytes) : decodePng(bytes))
    return picture
  } catch (error) {
    // The browser may well show what is refused here. Then its colors are those of the canvas.
    if (error instanceof Refusal) return undefined
    throw error
  }
}

/**
 * Whether all browsers turn a picture the same way. If its details are odd, they may not, and `cleaned`
 * can lack a note that decides it here.
 */
const isSteady = (bytes: Bytes, cleaned: Bytes, format: Format): boolean => {
  if (format !== "jpeg") return orientationIn(bytes, format) === orientationIn(cleaned, format)
  const blocks = [...jpegSegments(bytes)].filter(({ marker }) => marker === 0xe1)
  const { chromium, firefox, webkit } = lookOf(blocks.map(({ data }) => data)).turned
  return chromium === firefox && chromium === webkit
}

/**
 * Reads a picture that states other colors than those of ordinary screens. A browser's canvas gives
 * only the latter, so that what lies beyond them would be lost, as with photos from most phones.
 * Where that can't be helped, the `loss` says so. `cleaned` is the file without its metadata, if that
 * could be taken out.
 */
export const colorsIn = async (
  bytes: Bytes,
  format: Format,
  cleaned: Bytes = bytes,
): Promise<Colors> => {
  const { profile, loss } = await stated(cleaned, format).catch(() => ({
    profile: undefined,
    loss: undefined,
  }))
  if (profile === undefined || isUsual(Uint8Array.from(profile))) return { loss }
  // Only the canvas knows how this browser shows it, and that is what a person has seen.
  const picture = isSteady(bytes, cleaned, format) ? await read(cleaned, format) : undefined
  // The one of a screen can say whose it is.
  const own = picture?.profile && plain(picture.profile)?.profile
  if (picture === undefined || own === undefined) return { loss: "colors" }
  const { width, height, pixels } = picture
  const data = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length)
  return { own: { pixels: { width, height, data }, profile: own } }
}

/** The header of a PNG and what comes before it always take as much. */
const afterHeader = 33

/** Puts a profile into a file that an encoder made, which knows nothing about colors. */
export const withProfile = async (bytes: Bytes, format: Format, profile: Bytes): Promise<Bytes> => {
  const blob =
    format === "jpeg"
      ? dress(bytes, { profile })
      : new Blob([
          bytes.subarray(0, afterHeader),
          await profileChunk(profile),
          bytes.subarray(afterHeader),
        ])
  return new Uint8Array(await blob.arrayBuffer())
}
