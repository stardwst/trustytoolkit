import encode, { init } from "@jsquash/jpeg/encode.js"

import { plain } from "../clean/profile.ts"
import { rowsOf, type Picture } from "./picture.ts"
import { Refusal, type Loss, type Output } from "./protocol.ts"

/** Hard to tell from the original, at about half the size of the highest setting. */
const quality = 0.92

/** The canvas is filled this many rows at a time, so that a big photo isn't in memory once more. */
const strip = 256

const ascii = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0))

const exifMark = ascii("Exif\0\0")
const profileMark = ascii("ICC_PROFILE\0")

/** A segment's length is two bytes, and counts those two. */
const longest = 65_535 - 2

const segment = (marker: number, ...parts: ArrayLike<number>[]): Uint8Array<ArrayBuffer> => {
  const length = 2 + parts.reduce((sum, part) => sum + part.length, 0)
  return Uint8Array.from([
    0xff,
    marker,
    length >> 8,
    length & 0xff,
    ...parts.flatMap((part) => Array.from(part)),
  ])
}

/** Whether photo details are short enough for a JPG to hold them. */
const fits = (details: Uint8Array): boolean => details.length + exifMark.length <= longest

const exifSegments = (details: Uint8Array): Uint8Array<ArrayBuffer>[] =>
  fits(details) ? [segment(0xe1, exifMark, details)] : []

const profileSegments = (profile: Uint8Array): Uint8Array<ArrayBuffer>[] => {
  const room = longest - profileMark.length - 2
  const count = Math.ceil(profile.length / room)
  return Array.from({ length: count }, (_, index) =>
    segment(
      0xe2,
      profileMark,
      [index + 1, count],
      profile.subarray(index * room, (index + 1) * room),
    ),
  )
}

const startsWith = (bytes: Uint8Array, mark: number[], at: number): boolean =>
  mark.every((byte, index) => bytes[at + index] === byte)

/** Where the segments at the start of a JPG begin and end, up to the first about its pixels. */
const headOf = (jpeg: Uint8Array): { start: number; end: number }[] => {
  const found: { start: number; end: number }[] = []
  let start = 2
  // Segments E0 to EF belong to applications, such as a color profile.
  while (jpeg[start] === 0xff && ((jpeg[start + 1] ?? 0) & 0xf0) === 0xe0) {
    const end = start + 2 + (((jpeg[start + 2] ?? 0) << 8) | (jpeg[start + 3] ?? 0))
    found.push({ start, end })
    start = end
  }
  return found
}

/**
 * Puts a color profile and photo details into a finished JPG. The canvas doesn't know about
 * either: it was given plain numbers, so what it says about their colors is replaced.
 */
export const dress = (
  jpeg: Uint8Array<ArrayBuffer>,
  { profile, details }: Pick<Picture, "profile" | "details">,
): Blob => {
  const head = headOf(jpeg)
  const kept = head
    .filter(({ start }) => !profile || !startsWith(jpeg, profileMark, start + 4))
    .map(({ start, end }) => ({ intro: jpeg[start + 1] === 0xe0, bytes: jpeg.slice(start, end) }))
  return new Blob(
    [
      jpeg.slice(0, 2),
      ...kept.filter(({ intro }) => intro).map(({ bytes }) => bytes),
      ...(details ? exifSegments(details) : []),
      ...(profile ? profileSegments(profile) : []),
      ...kept.filter(({ intro }) => !intro).map(({ bytes }) => bytes),
      jpeg.subarray(head.at(-1)?.end ?? 2),
    ],
    { type: "image/jpeg" },
  )
}

/** Lays pixels on white, in place, and says whether any let it through. */
export const flatten = (pixels: Uint8ClampedArray): boolean => {
  let seen = false
  for (let at = 0; at < pixels.length; at += 4) {
    const alpha = pixels[at + 3] ?? 255
    if (alpha === 255) continue
    seen = true
    for (let channel = at; channel < at + 3; channel += 1) {
      pixels[channel] = ((pixels[channel] ?? 0) * alpha + 255 * (255 - alpha)) / 255
    }
    pixels[at + 3] = 255
  }
  return seen
}

/** Solid colors that differ from pixel to pixel, so that no made-up answer matches them by chance. */
const known = Uint8ClampedArray.from({ length: 16 * 16 * 4 }, (_, at) =>
  at % 4 === 3 ? 255 : (at * 67 + (at >> 6) * 29) & 255,
)

/**
 * Some browsers keep what is on a canvas from the page, so that it can't be used to tell devices
 * apart. They answer with noise or a blank picture instead, also when the canvas makes a JPG.
 */
const canReadCanvas = (): boolean => {
  const context = new OffscreenCanvas(16, 16).getContext("2d", { willReadFrequently: true })
  if (!context) return false
  context.putImageData(new ImageData(known.slice(), 16), 0, 0)
  return context.getImageData(0, 0, 16, 16).data.every((value, at) => value === known[at])
}

type Encoded = { jpeg: Uint8Array<ArrayBuffer>; transparent: boolean }

/** A browser may take a canvas that is too big for it, and leave it empty without an error. */
const isPainted = (context: OffscreenCanvasRenderingContext2D, width: number, height: number) =>
  context.getImageData(width - 1, height - 1, 1, 1).data[3] === 255

const encodeOnCanvas = async (picture: Picture): Promise<Encoded> => {
  const { width, height } = picture
  const canvas = new OffscreenCanvas(width, height)
  // Read back on purpose: this also keeps the canvas off the graphics card, which has a lower limit.
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Refusal("size")

  let transparent = false
  for (let row = 0; row < height; row += strip) {
    const rows = rowsOf(picture, row, strip)
    transparent = flatten(rows) || transparent
    context.putImageData(new ImageData(rows, width), 0, row)
  }
  if (!isPainted(context, width, height)) throw new Refusal("size")

  const encoded = await canvas.convertToBlob({ type: "image/jpeg", quality })
  // Gives the memory back now, as the next picture may need it.
  canvas.width = 0
  return { jpeg: new Uint8Array(await encoded.arrayBuffer()), transparent }
}

/** For browsers whose canvas can't be trusted. It is slower and takes more memory. */
const encodeWithoutCanvas = async (picture: Picture): Promise<Encoded> => {
  const pixels = rowsOf(picture, 0, picture.height)
  const transparent = flatten(pixels)
  // Fails as anything else does if the encoder can't be loaded, and not as a lack of memory.
  await encode(new ImageData(new Uint8ClampedArray(4), 1))
  try {
    const image = new ImageData(pixels, picture.width)
    const jpeg = new Uint8Array(await encode(image, { quality: quality * 100 }))
    return { jpeg, transparent }
  } catch {
    // An encoder that ran out of memory is of no more use.
    await init()
    throw new Refusal("size")
  }
}

export const encodeJpeg = async (picture: Picture): Promise<{ output: Output; losses: Loss[] }> => {
  const { details } = picture
  // The one of a screen can say whose it is.
  const profile = picture.profile && plain(picture.profile)?.profile
  const kept = details && fits(details) ? details : undefined
  const { jpeg, transparent } = await (canReadCanvas()
    ? encodeOnCanvas(picture)
    : encodeWithoutCanvas(picture))
  const losses: Loss[] = []
  if (transparent) losses.push("transparency")
  if (details && !kept) losses.push("unkept")
  if (picture.profile && !profile) losses.push("colors")
  return {
    output: {
      blob: dress(jpeg, { profile }),
      detailed: kept && dress(jpeg, { profile, details: kept }),
    },
    losses,
  }
}
