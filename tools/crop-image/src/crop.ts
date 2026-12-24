import type { Recipe } from "@trustytoolkit/image/encode"
import { types, type Format, type Kind } from "@trustytoolkit/image/inspect"
import { writeLossy, written } from "@trustytoolkit/image/lossy"
import type { Pixels, Size } from "@trustytoolkit/image/pixels"

import { isWhole, type Area } from "./frame.ts"

type Bytes = Uint8Array<ArrayBuffer>

export type Image = Size & {
  kind: Kind
  /** How large the file is as it came. */
  bytes: number
  /** The file without its metadata, if it can be handed back like that. */
  original: Bytes | undefined
}

/** What cropping needs from the browser, so that a spec can do without it. */
export type Tools = {
  encode: (pixels: Pixels, recipe: Recipe) => Promise<Bytes | undefined>
  cut: (area: Area) => Pixels
}

export type Cropped = Size & { blob: Blob; format: Format }

const write = async (pixels: Pixels, { kind, bytes }: Image, tools: Tools): Promise<Bytes> => {
  const { format, lossless } = kind
  // Packing a PNG finds out by itself whether a list of colors is enough for it.
  if (format === "png") return written(await tools.encode(pixels, { format }))
  return format === "webp" && lossless
    ? written(await tools.encode(pixels, { format, quality: "lossless" }))
    : writeLossy(pixels, { format, most: bytes }, tools)
}

/** Keeps a part of an image, in the image's own format. */
export const crop = async (image: Image, area: Area, tools: Tools): Promise<Cropped> => {
  const { kind, original } = image
  const { width, height } = area
  // Nothing is cut off, so its quality isn't touched either.
  const bytes =
    isWhole(area, image) && original ? original : await write(tools.cut(area), image, tools)
  return {
    format: kind.format,
    blob: new Blob([bytes], { type: types[kind.format] }),
    width,
    height,
  }
}
