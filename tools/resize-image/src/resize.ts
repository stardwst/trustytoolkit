import type { Made } from "@trustytoolkit/compress-image/batch/protocol"
import type { Recipe } from "@trustytoolkit/compress-image/image/encode"
import { types, type Kind } from "@trustytoolkit/compress-image/image/inspect"
import type { Pixels, Size } from "@trustytoolkit/compress-image/image/pixels"

type Bytes = Uint8Array<ArrayBuffer>

export type Image = Size & {
  kind: Kind
  /** The file without its metadata, if that could be taken out. */
  original: Bytes | undefined
}

/** What resizing needs from the browser, so that a spec can do without it. */
export type Tools = {
  encode: (pixels: Pixels, recipe: Recipe) => Promise<Bytes | undefined>
  scale: (size: Size) => Pixels
}

/** High enough that saving the image once more can't be seen. */
const quality = 90

const write = async (pixels: Pixels, kind: Kind, { encode }: Tools): Promise<Bytes> => {
  // A graphic with few colors stays one, or its file would grow while its picture shrinks.
  const few =
    kind.format === "png" && kind.palette
      ? await encode(pixels, { format: "png", colors: { count: 256, quality: 100, least: 90 } })
      : undefined
  if (few) return few
  const recipe: Recipe =
    kind.format === "png"
      ? { format: "png" }
      : kind.format === "webp"
        ? { format: "webp", quality: kind.lossless ? "lossless" : quality }
        : { format: "jpeg", quality }
  const bytes = await encode(pixels, recipe)
  if (bytes === undefined) throw new Error("The picture couldn't be written.")
  return bytes
}

/** Gives an image a new size in its own format. */
export const resize = async (image: Image, size: Size, tools: Tools): Promise<Made> => {
  const { kind, original } = image
  const same = size.width === image.width && size.height === image.height
  // Nothing to do, so its quality isn't touched either.
  const bytes = same && original ? original : await write(tools.scale(size), kind, tools)
  return {
    format: kind.format,
    blob: new Blob([bytes], { type: types[kind.format] }),
    width: size.width,
    height: size.height,
  }
}
