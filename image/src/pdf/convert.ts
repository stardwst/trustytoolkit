import { isLacking } from "@trustytoolkit/utils/browser"
import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { checkPng, isWholeStill } from "../converter/decodePng.ts"
import { Refusal } from "../converter/protocol.ts"
import type { Format } from "../inspect.ts"
import { knownIn } from "../neighbors.ts"
import { createWriter } from "./document.ts"
import { redraw, shrink, type Source } from "./draw.ts"
import { isWholeJpeg, readJpeg } from "./jpeg.ts"
import { layOut, placement, type Settings } from "./layout.ts"
import { isAnimated, type Notice } from "./notices.ts"
import { uprightSize, type Bytes, type Picture } from "./picture.ts"
import { isHdr, isWholePng, readPng } from "./png.ts"

/** Why an image can't be used. */
export type Problem = "format" | "damaged" | "size" | "blocked" | "unsupported"

export type Check = { problem: Problem } | { thumbnail: Blob; notices: Notice[] }

const every: readonly Format[] = ["jpeg", "png", "webp"]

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

/** What a PNG can't be used for. One that a browser still shows whole is drawn anew. */
const problemOf = async (bytes: Bytes): Promise<Problem | undefined> => {
  try {
    await checkPng(bytes)
    return undefined
  } catch (error) {
    if (error instanceof Refusal && error.problem === "size") return "size"
    return (await isWholeStill(bytes)) ? undefined : "damaged"
  }
}

/** What goes into the PDF as it is. `undefined` if the browser has to draw the image anew. */
const readWhole = async ({ bytes, format }: Source): Promise<Picture | undefined> => {
  if (format === "jpeg") return readJpeg(bytes)
  return format === "png" ? readPng(bytes) : undefined
}

/** Looks whether a file is an image in one of these formats that can be put into a PDF. */
export const check = async (file: Blob, formats: readonly Format[]): Promise<Check> => {
  const bytes = await read(file)
  const known = knownIn(bytes)
  const format = formats.find((taken) => taken === known)
  if (format === undefined) return { problem: "format" }
  if (!isWhole(bytes, format)) return { problem: "damaged" }
  // Every PNG is packed, so without this there is no telling what is in it.
  if (format === "png" && isLacking("DecompressionStream")) return { problem: "unsupported" }
  const refused = format === "png" ? await problemOf(bytes) : undefined
  if (refused !== undefined) return { problem: refused }
  const source = { file, bytes, format }
  const problem = canvasProblem()
  const whole = problem && (await readWhole(source))
  if (problem && !whole) return { problem }
  try {
    const found: Notice[] = []
    if (isAnimated(bytes)) found.push("animated")
    if (format === "png" && (await isHdr(bytes))) found.push("hdr")
    if (problem === undefined) {
      const { thumbnail, clear } = await shrink(source)
      return { thumbnail, notices: clear ? ["clear", ...found] : found }
    }
    // There is no small picture, or only noise, so the list gets the image itself.
    ;(await createImageBitmap(file)).close()
    return { thumbnail: file, notices: whole?.clear ? ["clear", ...found] : found }
  } catch {
    return { problem: "damaged" }
  }
}

const pictureOf = async (file: Blob): Promise<Picture> => {
  const bytes = await read(file)
  const known = knownIn(bytes)
  const format = every.find((name) => name === known)
  if (format === undefined) throw new Error("The file has changed.")
  const source = { file, bytes, format }
  const lossy = format === "jpeg" || (format === "webp" && !keepsPixels(bytes))
  return (await readWhole(source)) ?? redraw(source, { lossy })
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
