import { decodeJpeg, init } from "../converter/decodeJpeg.ts"
import { decodePng } from "../converter/decodePng.ts"
import { dress } from "../converter/jpeg.ts"
import { isUsual } from "../converter/onScreen.ts"
import type { Picture } from "../converter/picture.ts"
import { profileChunk } from "../converter/png.ts"
import { colorsOf } from "../converter/pngColors.ts"
import { Refusal } from "../converter/protocol.ts"
import { MakeError } from "../failure.ts"
import { pngChunks, webpChunks, type Format } from "../inspect.ts"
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

/** Loads what reads a JPG. Call it when the worker starts, for the same reason as `load`. */
export const loadDecoder = (): void => void init()

const read = async (bytes: Bytes, format: Format): Promise<Picture | undefined> => {
  if (format === "webp") return undefined
  try {
    const { picture } = await (format === "jpeg" ? decodeJpeg(bytes) : decodePng(bytes))
    return picture
  } catch (error) {
    // The browser may well show what is refused here. Then its colors are those of the canvas.
    if (error instanceof Refusal) return undefined
    if (format !== "jpeg" || error instanceof RangeError) throw error
    // The next picture gets a new decoder: this one didn't arrive, or ran out of memory.
    loadDecoder()
    throw error instanceof WebAssembly.RuntimeError ? error : new MakeError("load")
  }
}

/**
 * Reads a picture that states other colors than those of ordinary screens. A browser's canvas gives
 * only the latter, so that what lies beyond them would be lost, as with photos from most phones.
 * Where that can't be helped, the `loss` says so.
 */
export const colorsIn = async (bytes: Bytes, format: Format): Promise<Colors> => {
  const { profile, loss } = await stated(bytes, format).catch(() => ({
    profile: undefined,
    loss: undefined,
  }))
  if (profile === undefined || isUsual(Uint8Array.from(profile))) return { loss }
  const picture = await read(bytes, format)
  if (picture?.profile === undefined) return { loss: "colors" }
  const { width, height, pixels, profile: own } = picture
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
