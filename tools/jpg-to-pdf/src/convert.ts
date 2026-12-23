import { createWriter } from "./document.ts"
import { redraw, shrink } from "./draw.ts"
import { isWholeJpeg, readJpeg } from "./jpeg.ts"
import { layOut, placement, type Settings } from "./layout.ts"
import { formatOf, uprightSize, type Bytes, type Format, type Picture } from "./picture.ts"
import { isWholePng, readPng } from "./png.ts"

/** Why an image can't be used. */
export type Problem = "format" | "heic" | "damaged"

export type Check = { problem: Problem } | { thumbnail: Blob }

const read = async (file: Blob): Promise<Bytes> => new Uint8Array(await file.arrayBuffer())

/** WebP is two formats in one: one for photos, and one that keeps every pixel. */
const keepsPixels = (bytes: Bytes): boolean => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 12
  while (at + 8 <= bytes.length) {
    if (view.getUint32(at) === 0x5650384c /* VP8L */) return true
    const size = view.getUint32(at + 4, true)
    at += 8 + size + (size % 2)
  }
  return false
}

const isWhole = (bytes: Bytes, format: Format): boolean => {
  if (format === "jpeg") return isWholeJpeg(bytes)
  return format !== "png" || isWholePng(bytes)
}

export const check = async (file: Blob): Promise<Check> => {
  const bytes = await read(file)
  const format = formatOf(bytes)
  if (format === undefined) return { problem: "format" }
  if (format === "heic") return { problem: "heic" }
  if (!isWhole(bytes, format)) return { problem: "damaged" }
  try {
    return { thumbnail: await shrink(file) }
  } catch {
    return { problem: "damaged" }
  }
}

const pictureOf = async (file: Blob): Promise<Picture> => {
  const bytes = await read(file)
  const format = formatOf(bytes)
  if (format === "jpeg") return readJpeg(bytes) ?? redraw(file, { lossy: true })
  if (format === "png") return (await readPng(bytes)) ?? redraw(file, { lossy: false })
  return redraw(file, { lossy: !keepsPixels(bytes) })
}

/** Puts each image on a page of its own, in order. `report` gets the share done, from 0 to 1. */
export const convert = async (
  files: Blob[],
  settings: Settings,
  report: (share: number) => void,
): Promise<Blob> => {
  const writer = createWriter()
  for (const [index, file] of files.entries()) {
    // One at a time, on purpose: only one image is in memory.
    // oxlint-disable-next-line no-await-in-loop
    const picture = await pictureOf(file)
    const layout = layOut(uprightSize(picture), settings)
    writer.add({ picture, page: layout.page, matrix: placement(picture.orientation, layout) })
    report((index + 1) / files.length)
  }
  return writer.finish()
}
