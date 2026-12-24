import { pngChunk } from "./chunk.ts"
import { pngChunks, startsWith, webpChunks, type Format } from "./inspect.ts"

/** How the camera was held, as EXIF counts it. 1 is upright. */
export type Orientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export const upright = 1

const isOrientation = (value: number): value is Orientation => value >= 1 && value <= 8

/** How the entries of a TIFF file begin that says which way up it is: one number of 16 bits. */
const orientationTag = 0x0112
const short = 3

/**
 * Reads which way up a picture is from its EXIF data, which is laid out as a TIFF file. Data that is
 * damaged or cut off counts as upright, as it does for browsers when they show a JPG. They only
 * disagree about rare files: Firefox forgives two missing bytes, for one.
 *
 * Some data never gets that far in a browser, and is followed here because the file does say it. No
 * browser turns a WebP, a JPG with the data after its pixels, or a PNG where it comes after the
 * pixels, has a wrong checksum, or starts with the name that only a JPG needs. WebKit turns no PNG.
 */
export const orientationOf = (exif: Uint8Array): Orientation => {
  const tiff = startsWith(exif, "Exif\0\0") ? exif.subarray(6) : exif
  const little = startsWith(tiff, "II*\0")
  if (tiff.length < 8 || (!little && !startsWith(tiff, "MM\0*"))) return upright
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  const list = view.getUint32(4, little)
  if (list + 2 > tiff.length) return upright
  const count = view.getUint16(list, little)
  for (let index = 0; index < count; index += 1) {
    const entry = list + 2 + index * 12
    if (entry + 12 > tiff.length) return upright
    if (view.getUint16(entry, little) === orientationTag) {
      const single =
        view.getUint16(entry + 2, little) === short && view.getUint32(entry + 4, little) === 1
      const value = view.getUint16(entry + 8, little)
      return single && isOrientation(value) ? value : upright
    }
  }
  return upright
}

/** Metadata that says how the picture is turned, and nothing else. */
const turned = (orientation: Orientation): Uint8Array<ArrayBuffer> => {
  const tiff = new Uint8Array(26)
  const view = new DataView(tiff.buffer)
  view.setUint32(0, 0x4d4d002a)
  view.setUint32(4, 8)
  view.setUint16(8, 1)
  view.setUint16(10, 0x0112)
  view.setUint16(12, 3)
  view.setUint32(14, 1)
  view.setUint16(18, orientation)
  return tiff
}

const latin = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0))

const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let offset = 0
  for (const part of parts) {
    whole.set(part, offset)
    offset += part.length
  }
  return whole
}

/** Where the picture's data ends: at the first marker that isn't part of it. */
const scanEnd = (bytes: Uint8Array, start: number): number => {
  let index = bytes.indexOf(0xff, start)
  while (index !== -1) {
    const next = bytes[index + 1] ?? 0
    if (next !== 0 && next !== 0xff && (next < 0xd0 || next > 0xd7)) return index
    index = bytes.indexOf(0xff, index + 1)
  }
  throw new RangeError("The JPG is cut short.")
}

/** `APP0` to `APP15`, which programs use as they like, and comments. */
const isNote = (marker: number): boolean => (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe

/** The notes that a program needs to show the colors right. */
const isColor = (marker: number, data: Uint8Array): boolean =>
  (marker === 0xe0 && startsWith(data, "JFIF\0")) ||
  (marker === 0xe2 && startsWith(data, "ICC_PROFILE\0")) ||
  (marker === 0xee && startsWith(data, "Adobe"))

const cleanJpeg = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
  const parts: Uint8Array[] = []
  let orientation: Orientation | undefined
  let index = 2
  for (;;) {
    if (bytes[index] !== 0xff) throw new RangeError("The JPG is damaged.")
    const marker = bytes[index + 1]
    if (marker === undefined) throw new RangeError("The JPG is cut short.")
    if (marker === 0xff) {
      index += 1
      continue
    }
    // The end of the picture. Phones put videos and second pictures after it.
    if (marker === 0xd9) break
    const end = index + 2 + (((bytes[index + 2] ?? 0) << 8) | (bytes[index + 3] ?? 0))
    if (end > bytes.length || end < index + 4) throw new RangeError("The JPG is cut short.")
    const data = bytes.subarray(index + 4, end)
    // A second one doesn't count, as in every browser.
    if (marker === 0xe1 && startsWith(data, "Exif\0\0")) orientation ??= orientationOf(data)
    const kept = !isNote(marker) || isColor(marker, data)
    const last = marker === 0xda ? scanEnd(bytes, end) : end
    if (kept) parts.push(bytes.subarray(index, last))
    index = last
  }
  const note = turned(orientation ?? upright)
  const exif = join([Uint8Array.of(0xff, 0xe1, 0, 34), latin("Exif\0\0"), note])
  return join([
    Uint8Array.of(0xff, 0xd8),
    ...((orientation ?? upright) === upright ? [] : [exif]),
    ...parts,
    Uint8Array.of(0xff, 0xd9),
  ])
}

/** The parts of a PNG that decide what it looks like. */
const visible = new Set("IHDR PLTE tRNS IDAT IEND sRGB gAMA cHRM iCCP cICP sBIT".split(" "))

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

const cleanPng = (
  bytes: Uint8Array,
  orientation = orientationIn(bytes, "png"),
): Uint8Array<ArrayBuffer> => {
  const chunks = [...pngChunks(bytes)]
  const [header, ...rest] = chunks
    .filter(({ name }) => visible.has(name))
    .map(({ start, end }) => bytes.subarray(start, end))
  return join([
    bytes.subarray(0, 8),
    header ?? new Uint8Array(),
    ...(orientation === upright ? [] : [pngChunk("eXIf", turned(orientation))]),
    ...rest,
  ])
}

const webpChunk = (name: string, data: Uint8Array): Uint8Array => {
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, data.length, true)
  return join([latin(name), size, data, new Uint8Array(data.length % 2)])
}

/**
 * Whether the file shows sideways in some browsers although it says how to turn it: most don't look
 * at that in a WebP, and some not in a PNG. Such a file can't be handed back as it is.
 */
export const isSideways = (bytes: Uint8Array, format: Format): boolean =>
  format !== "jpeg" && orientationIn(bytes, format) !== upright

const cleanWebp = (
  bytes: Uint8Array,
  orientation = orientationIn(bytes, "webp"),
): Uint8Array<ArrayBuffer> => {
  const chunks = [...webpChunks(bytes)]
  const parts = chunks
    .filter(({ name }) => ["VP8X", "ICCP", "ALPH", "VP8 ", "VP8L"].includes(name))
    .map(({ name, data }) => {
      if (name !== "VP8X") return webpChunk(name, data)
      const flags = new Uint8Array(data)
      // The header says which other parts there are: 8 stands for EXIF and 4 for XMP.
      flags[0] = ((flags[0] ?? 0) & ~12) | (orientation === upright ? 0 : 8)
      return webpChunk(name, flags)
    })
  if (orientation !== upright) parts.push(webpChunk("EXIF", turned(orientation)))
  const body = join([latin("WEBP"), ...parts])
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, body.length, true)
  return join([latin("RIFF"), size, body])
}

/** The same picture in a file that doesn't say how to turn it, so that every browser leaves it be. */
export const leveled = (bytes: Uint8Array, format: Noted): Uint8Array<ArrayBuffer> =>
  format === "png" ? cleanPng(bytes, upright) : cleanWebp(bytes, upright)

const cleaners = { jpeg: cleanJpeg, png: cleanPng, webp: cleanWebp }

/**
 * The same picture, bit for bit, without what was noted in the file: where and when it was taken,
 * with what, a thumbnail, or a video that belongs to it. Colors and the way it is turned stay.
 * `undefined` if the file isn't put together as it should be, though it may still open.
 */
export const clean = (bytes: Uint8Array, format: Format): Uint8Array<ArrayBuffer> | undefined => {
  try {
    return cleaners[format](bytes)
  } catch {
    return undefined
  }
}
