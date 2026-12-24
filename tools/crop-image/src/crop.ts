import type { Recipe } from "@trustytoolkit/image/encode"
import { types, type Format, type Kind } from "@trustytoolkit/image/inspect"
import { high, writeLossy, written, type LossyRecipe } from "@trustytoolkit/image/lossy"
import type { Pixels, Size } from "@trustytoolkit/image/pixels"

import { isWhole, type Area } from "./frame.ts"

type Bytes = Uint8Array<ArrayBuffer>

export type Image = Size & {
  kind: Kind
  /** How large the file is as it came. */
  bytes: number
  /** How many pixels of a JPG share a color, across as well as down. */
  chroma: 1 | 2
  /** The file without its metadata, if it can be handed back like that. */
  original: Bytes | undefined
}

/** What cropping needs from the browser, so that a spec can do without it. */
export type Tools = {
  encode: (pixels: Pixels, recipe: Recipe) => Promise<Bytes | undefined>
  cut: (area: Area) => Pixels
}

/** `quality`, from 0 to 100, is only there if the picture was compressed with a loss. */
export type Cropped = Size & { blob: Blob; format: Format; quality: number | undefined }

/** The lowest quality that still looks like the original. */
const low = 80

/** What to try, in order. The colors never get coarser than they came. */
const recipesFor = (
  format: "jpeg" | "webp",
  chroma: 1 | 2,
): readonly [LossyRecipe, ...LossyRecipe[]] => {
  if (format === "webp") {
    return [
      { format, quality: high },
      { format, quality: low },
    ]
  }
  // Each pixel first gets its own color, as the frame seldom starts where the pairs in the file do.
  return [
    { format, quality: high, chroma: 1 },
    ...(chroma === 2 ? [{ format, quality: high, chroma }] : []),
    { format, quality: low, chroma },
  ]
}

const write = async (
  pixels: Pixels,
  { kind, bytes, chroma }: Image,
  tools: Tools,
): Promise<{ bytes: Bytes; quality?: number }> => {
  const { format, lossless } = kind
  // Packing a PNG finds out by itself whether a list of colors is enough for it.
  if (format === "png") return { bytes: written(await tools.encode(pixels, { format })) }
  if (format === "webp" && lossless) {
    return { bytes: written(await tools.encode(pixels, { format, quality: "lossless" })) }
  }
  const made = await writeLossy(pixels, recipesFor(format, chroma), bytes, tools)
  return { bytes: made.bytes, quality: Number(made.recipe.quality) }
}

/** Keeps a part of an image, in the image's own format. */
export const crop = async (image: Image, area: Area, tools: Tools): Promise<Cropped> => {
  const { kind, original } = image
  const { width, height } = area
  // Nothing is cut off, so its quality isn't touched either.
  const made =
    isWhole(area, image) && original
      ? { bytes: original }
      : await write(tools.cut(area), image, tools)
  return {
    format: kind.format,
    blob: new Blob([made.bytes], { type: types[kind.format] }),
    quality: "quality" in made ? made.quality : undefined,
    width,
    height,
  }
}
