import type { Made } from "@trustytoolkit/image/batch/protocol"
import type { Recipe } from "@trustytoolkit/image/encode"
import { types, type Kind } from "@trustytoolkit/image/inspect"
import { high, writeLossy, written } from "@trustytoolkit/image/lossy"
import type { Pixels, Size } from "@trustytoolkit/image/pixels"

type Bytes = Uint8Array<ArrayBuffer>

export type Image = Size & {
  kind: Kind
  /** How large the file is as it came. */
  bytes: number
  /** The file without its metadata, if it can be handed back like that. */
  original: Bytes | undefined
}

/** What resizing needs from the browser, so that a spec can do without it. */
export type Tools = {
  encode: (pixels: Pixels, recipe: Recipe) => Promise<Bytes | undefined>
  scale: (size: Size) => Pixels
}

const isLarger = (a: Size, b: Size): boolean => a.width * a.height > b.width * b.height

const write = async (pixels: Pixels, image: Image, tools: Tools): Promise<Bytes> => {
  const { kind } = image
  const { encode } = tools
  if (kind.format !== "png" && !kind.lossless) {
    const { format } = kind
    const { bytes } = await writeLossy(
      pixels,
      [
        { format, quality: high },
        { format, quality: 80 },
        { format, quality: 70 },
      ],
      isLarger(pixels, image) ? Number.POSITIVE_INFINITY : image.bytes,
      tools,
    )
    return bytes
  }
  // A graphic with few colors stays one, or its file would grow while its picture shrinks.
  const few =
    kind.format === "png" && kind.palette
      ? await encode(pixels, { format: "png", colors: { count: 256, quality: 100, least: 90 } })
      : undefined
  if (few) return few
  return written(
    await encode(
      pixels,
      kind.format === "png" ? { format: "png" } : { format: "webp", quality: "lossless" },
    ),
  )
}

/** Gives an image a new size in its own format. */
export const resize = async (image: Image, size: Size, tools: Tools): Promise<Made> => {
  const { kind, original } = image
  const same = size.width === image.width && size.height === image.height
  // Nothing to do, so its quality isn't touched either.
  const bytes = same && original ? original : await write(tools.scale(size), image, tools)
  return {
    format: kind.format,
    blob: new Blob([bytes], { type: types[kind.format] }),
    width: size.width,
    height: size.height,
  }
}
