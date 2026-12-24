import { webpChunk } from "./chunk.ts"
import { join, latin, type Bytes } from "./clean/bytes.ts"
import { pngChunks, startsWith, webpChunks, type Format } from "./inspect.ts"

/** How the camera was held, as EXIF counts it. 1 is upright. */
export type Orientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export const upright = 1

const isOrientation = (value: number): value is Orientation => value >= 1 && value <= 8

/** How the entries of a TIFF file begin that says which way up it is: one number of 16 bits. */
const orientationTag = 0x0112
const short = 3

/**
 * EXIF data without the name that a JPG puts in front. The name ends with a zero and one more byte,
 * which only fills it up. It should be a zero too, but a few programs write another one, and
 * Chromium and WebKit don't mind.
 */
export const tiffIn = (exif: Uint8Array): Uint8Array =>
  startsWith(exif, "Exif\0") ? exif.subarray(6) : exif

/**
 * Which way up a picture is, if its EXIF data says it. That is laid out as a TIFF file. Data that is
 * damaged or cut off says nothing, as it does to browsers when they show a JPG. They only disagree
 * about rare files: Firefox forgives two missing bytes, for one.
 *
 * Some data never gets that far in a browser, and is followed here because the file does say it. No
 * browser turns a WebP, a JPG with the data after its pixels, or a PNG where it comes after the
 * pixels, has a wrong checksum, or starts with the name that only a JPG needs. WebKit turns no PNG.
 */
export const statedOrientation = (exif: Uint8Array): Orientation | undefined => {
  const tiff = tiffIn(exif)
  const little = startsWith(tiff, "II*\0")
  if (tiff.length < 8 || (!little && !startsWith(tiff, "MM\0*"))) return undefined
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  const list = view.getUint32(4, little)
  if (list + 2 > tiff.length) return undefined
  const count = view.getUint16(list, little)
  for (let index = 0; index < count; index += 1) {
    const entry = list + 2 + index * 12
    if (entry + 12 > tiff.length) return undefined
    if (view.getUint16(entry, little) === orientationTag) {
      const single =
        view.getUint16(entry + 2, little) === short && view.getUint32(entry + 4, little) === 1
      const value = view.getUint16(entry + 8, little)
      return single && isOrientation(value) ? value : undefined
    }
  }
  return undefined
}

/** Which way up a picture is by its EXIF data. It is upright if that doesn't say. */
export const orientationOf = (exif: Uint8Array): Orientation => statedOrientation(exif) ?? upright

/** Where a format other than JPG notes how the picture is turned. */
const notes = {
  png: { name: "eXIf", chunksOf: pngChunks },
  webp: { name: "EXIF", chunksOf: webpChunks },
}

/** The formats that not all browsers turn upright when the file says how. */
type Noted = keyof typeof notes

/** How a PNG or WebP says it is turned. */
export const orientationIn = (bytes: Uint8Array, format: Noted): Orientation => {
  const { name, chunksOf } = notes[format]
  try {
    const exif = [...chunksOf(bytes)].find((chunk) => chunk.name === name)
    return exif ? orientationOf(exif.data) : upright
  } catch {
    // It is cut off. The picture itself may well be fine.
    return upright
  }
}

/**
 * Whether the file shows sideways in some browsers although it says how to turn it: most don't look
 * at that in a WebP, and some not in a PNG. Such a file can't be handed back as it is.
 */
export const isSideways = (bytes: Uint8Array, format: Format): boolean =>
  format !== "jpeg" && orientationIn(bytes, format) !== upright

const leveledPng = (bytes: Uint8Array): Bytes => {
  const chunks = [...pngChunks(bytes)].filter(({ name }) => name !== notes.png.name)
  return join(bytes.subarray(0, 8), ...chunks.map(({ start, end }) => bytes.subarray(start, end)))
}

const leveledWebp = (bytes: Uint8Array): Bytes => {
  const chunks = [...webpChunks(bytes)].filter(({ name }) => name !== notes.webp.name)
  const parts = chunks.map(({ name, data }) => {
    const content = new Uint8Array(data)
    // The header says which other parts there are, and 8 stands for EXIF.
    if (name === "VP8X") content[0] = (content[0] ?? 0) & ~8
    return webpChunk(name, content)
  })
  return webpChunk("RIFF", join(latin("WEBP"), ...parts))
}

/** The same picture in a file that doesn't say how to turn it, so that every browser leaves it be. */
export const leveled = (bytes: Uint8Array, format: Noted): Bytes =>
  format === "png" ? leveledPng(bytes) : leveledWebp(bytes)
