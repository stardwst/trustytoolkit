import { isLacking } from "@trustytoolkit/utils/browser"
import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { clean } from "../clean/clean.ts"
import { isWhole as hasPixels } from "../clean/formats/png.ts"
import { isTooBig } from "../converter/decodePng.ts"
import { Refusal } from "../converter/protocol.ts"
import { MakeError } from "../failure.ts"
import { pngChunks, type Format } from "../inspect.ts"
import { orientationIn } from "../metadata.ts"
import { knownIn } from "../neighbors.ts"
import { headerIn } from "../png.ts"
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

/** What a PNG can't be used for. Browsers show different parts of a damaged one. */
const problemOf = async (bytes: Bytes): Promise<Problem | undefined> => {
  const [head] = pngChunks(bytes)
  const header = head && headerIn(head.data)
  if (header && isTooBig(header)) return "size"
  return (await hasPixels(bytes)) ? undefined : "damaged"
}

/** Our own reader is stricter than browsers, so it can refuse what they show. */
const take = async (bytes: Bytes, format: "jpeg" | "png"): Promise<Picture | undefined> => {
  if (format === "jpeg") return readJpeg(bytes)
  return readPng(bytes).catch((error: unknown) => {
    if (error instanceof Refusal) return undefined
    throw error
  })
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
  const photo = format === "jpeg" ? readJpeg(bytes) : undefined
  if (format === "jpeg" && photo === undefined) return undefined
  const cleaned = await clean(bytes, format).catch((error: unknown) => {
    // A PDF can only have one look, so it gets the one that this browser gives it.
    if (error instanceof MakeError && error.reason === "metadata") return undefined
    throw error
  })
  const picture = cleaned && (await take(cleaned, format))
  if (!picture) return "damaged"
  // Cleaning leaves out a note about how it is turned that browsers don't follow, unlike the list, and
  // one about its colors that is too short for them.
  if (photo) return { ...picture, orientation: photo.orientation, inverted: photo.inverted }
  const stated = orientationIn(bytes, "png")
  return stated === orientationIn(cleaned, "png") ? picture : { ...picture, orientation: stated }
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
  const problem = canvasProblem(true)
  const whole = problem && (await readWhole(source))
  if (problem && typeof whole !== "object") return { problem }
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
    return {
      thumbnail: file,
      notices: typeof whole === "object" && whole.clear ? ["clear", ...found] : found,
    }
  } catch {
    return { problem: "damaged" }
  }
}

type Taken = { picture: Picture; renewed: boolean; adjusted: boolean }

const pictureOf = async (file: Blob): Promise<Taken> => {
  const bytes = await read(file)
  const known = knownIn(bytes)
  const format = every.find((name) => name === known)
  if (format === undefined) throw new Error("The file has changed.")
  const source = { file, bytes, format }
  const lossy = format === "jpeg" || (format === "webp" && !keepsPixels(bytes))
  const whole = await readWhole(source)
  if (typeof whole === "object") return { picture: whole, renewed: false, adjusted: false }
  return { ...(await redraw(source, { lossy })), renewed: whole === "damaged" }
}

/**
 * `renewed` are the names of the files that are damaged, so that their pictures were saved anew, and
 * `adjusted` those of the ones whose colors Firefox fitted to the screen.
 */
export type Converted = { pdf: Blob; renewed: string[]; adjusted: string[] }

/** Puts each image on a page of its own, in order. `report` gets the share done, from 0 to 1. */
export const convert = async (
  files: File[],
  settings: Settings,
  report: (share: number) => void,
): Promise<Converted> => {
  const writer = createWriter()
  const damaged: string[] = []
  const fitted: string[] = []
  for (const [index, file] of files.entries()) {
    // One at a time, on purpose: only one image is in memory.
    // oxlint-disable-next-line no-await-in-loop
    const { picture, renewed, adjusted } = await pictureOf(file)
    if (renewed) damaged.push(file.name)
    if (adjusted) fitted.push(file.name)
    const layout = layOut(uprightSize(picture), settings)
    writer.add({ picture, page: layout.page, matrix: placement(picture.orientation, layout) })
    report((index + 1) / files.length)
  }
  return { pdf: await writer.finish(), renewed: damaged, adjusted: fitted }
}
