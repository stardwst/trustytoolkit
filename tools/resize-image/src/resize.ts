import type { Made } from "@trustytoolkit/compress-image/batch/protocol"
import type { Recipe } from "@trustytoolkit/compress-image/image/encode"
import { types, type Kind } from "@trustytoolkit/compress-image/image/inspect"
import type { Pixels, Size } from "@trustytoolkit/compress-image/image/pixels"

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

/**
 * The first is high enough that saving the image once more can't be seen. The others are for one
 * that came with a low quality, as a high one would only make the file large.
 */
const qualities = [90, 80, 70]

const isLarger = (a: Size, b: Size): boolean => a.width * a.height > b.width * b.height

const written = (bytes: Bytes | undefined): Bytes => {
  if (bytes === undefined) throw new Error("The picture couldn't be written.")
  return bytes
}

const writeLossy = async (
  pixels: Pixels,
  { format, most }: { format: "jpeg" | "webp"; most: number },
  { encode }: Pick<Tools, "encode">,
  [quality = 90, ...lower]: readonly number[] = qualities,
): Promise<Bytes> => {
  const bytes = written(await encode(pixels, { format, quality }))
  return bytes.length > most && lower.length > 0
    ? writeLossy(pixels, { format, most }, { encode }, lower)
    : bytes
}

const write = async (pixels: Pixels, image: Image, tools: Tools): Promise<Bytes> => {
  const { kind } = image
  const { encode } = tools
  if (kind.format !== "png" && !kind.lossless) {
    return writeLossy(
      pixels,
      {
        format: kind.format,
        most: isLarger(pixels, image) ? Number.POSITIVE_INFINITY : image.bytes,
      },
      tools,
    )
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
