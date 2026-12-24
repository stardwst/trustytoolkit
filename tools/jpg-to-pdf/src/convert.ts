import { clean } from "@trustytoolkit/image/clean"
import { isWhole as hasPixels } from "@trustytoolkit/image/clean/png"
import { MakeError } from "@trustytoolkit/image/failure"
import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { createWriter } from "./document.ts"
import { redraw, shrink, type Source } from "./draw.ts"
import { isWholeJpeg, readJpeg } from "./jpeg.ts"
import { layOut, placement, type Settings } from "./layout.ts"
import { formatOf, uprightSize, type Bytes, type Format, type Picture } from "./picture.ts"
import { isWholePng, readPng } from "./png.ts"

/** Why an image can't be used. */
export type Problem = "format" | "heic" | "damaged" | "blocked" | "unsupported"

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

/**
 * What goes into the PDF as it is, without anything that is hidden in the file. If the browser has to
 * draw the image anew, it is `undefined`, or `damaged` if that is the reason.
 */
export const readWhole = async ({
  bytes,
  format,
}: Source): Promise<Picture | "damaged" | undefined> => {
  if (format !== "jpeg" && format !== "png") return undefined
  const take = format === "jpeg" ? readJpeg : readPng
  const original = await take(bytes)
  if (original === undefined) return undefined
  const cleaned = await clean(bytes, format).catch((error: unknown) => {
    // A PDF can only have one look, so it gets the one that this browser gives it.
    if (error instanceof MakeError && error.reason === "metadata") return undefined
    throw error
  })
  const picture = cleaned && (await take(cleaned))
  if (!picture) return "damaged"
  // Cleaning leaves out a note about how it is turned that browsers don't follow, unlike the list, and
  // one about its colors that is too short for them.
  const { orientation, inverted } = original
  return { ...picture, orientation, inverted }
}

export const check = async (file: Blob): Promise<Check> => {
  const bytes = await read(file)
  const format = formatOf(bytes)
  if (format === undefined) return { problem: "format" }
  if (format === "heic") return { problem: "heic" }
  if (!isWhole(bytes, format)) return { problem: "damaged" }
  if (format === "png" && !(await hasPixels(bytes))) return { problem: "damaged" }
  const source = { file, bytes, format }
  const problem = canvasProblem()
  if (problem !== undefined && typeof (await readWhole(source)) !== "object") return { problem }
  try {
    if (problem === undefined) return { thumbnail: await shrink(source) }
    // There is no small picture, or only noise, so the list gets the image itself.
    ;(await createImageBitmap(file)).close()
    return { thumbnail: file }
  } catch {
    return { problem: "damaged" }
  }
}

type Taken = { picture: Picture; renewed: boolean }

const pictureOf = async (file: Blob): Promise<Taken> => {
  const bytes = await read(file)
  const format = formatOf(bytes)
  if (format === undefined || format === "heic") throw new Error("The file has changed.")
  const source = { file, bytes, format }
  const lossy = format === "jpeg" || (format === "webp" && !keepsPixels(bytes))
  const whole = await readWhole(source)
  if (typeof whole === "object") return { picture: whole, renewed: false }
  return { picture: await redraw(source, { lossy }), renewed: whole === "damaged" }
}

/** `renewed` are the names of the files that are damaged, so that their pictures were saved anew. */
export type Converted = { pdf: Blob; renewed: string[] }

/** Puts each image on a page of its own, in order. `report` gets the share done, from 0 to 1. */
export const convert = async (
  files: File[],
  settings: Settings,
  report: (share: number) => void,
): Promise<Converted> => {
  const writer = createWriter()
  const damaged: string[] = []
  for (const [index, file] of files.entries()) {
    // One at a time, on purpose: only one image is in memory.
    // oxlint-disable-next-line no-await-in-loop
    const { picture, renewed } = await pictureOf(file)
    if (renewed) damaged.push(file.name)
    const layout = layOut(uprightSize(picture), settings)
    writer.add({ picture, page: layout.page, matrix: placement(picture.orientation, layout) })
    report((index + 1) / files.length)
  }
  return { pdf: await writer.finish(), renewed: damaged }
}
