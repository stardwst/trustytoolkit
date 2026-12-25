import type { Made } from "../batch/protocol.ts"
import type { Recipe } from "../encode.ts"
import { types, type Kind } from "../inspect.ts"
import { chromaOf } from "../jpeg.ts"
import { paletteArea, type Pixels, type Size } from "../pixels.ts"
import type { Loss } from "../stated.ts"
import { fit } from "./search.ts"

type Bytes = Uint8Array<ArrayBuffer>

export type Strength = "light" | "balanced" | "strong"

/** How strongly to compress, or the most bytes that the file may have. */
export type Goal = { strength: Strength } | { limit: number }

export type Compressed = Made & {
  /** Whether the picture is still the original's, pixel for pixel. */
  kept: boolean
  /** Only `false` if there was a limit and nothing was small enough for it. */
  fits: boolean
  loss?: Loss
}

/** What compressing needs from the codecs, so that a spec can do without them. */
export type Tools = {
  encode: (pixels: Pixels, recipe: Recipe) => Promise<Bytes | undefined>
  repack: (bytes: Bytes) => Promise<Bytes>
  scale: (pixels: Pixels, size: Size) => Pixels
}

export type Image = {
  kind: Kind
  pixels: Pixels
  /** The file as it came, without its metadata if that could be taken out. */
  original: Bytes
  /** Whether the original shows sideways, so that the picture is always written anew. */
  sideways?: boolean
  /** Whether metadata couldn't be taken out, so that the original can't be handed back. */
  damaged?: boolean
  /** Whether other browsers see other parts of a PNG as see-through, so that it can't lose colors. */
  unclear?: boolean
}

/** Below this the loss in quality isn't worth it: the new file has to be 5% smaller at least. */
const worthwhile = 0.95

const quality: Record<Strength, number> = { light: 85, balanced: 75, strong: 55 }

const colors = {
  balanced: { count: 256, quality: 90, least: 50 },
  strong: { count: 128, quality: 65, least: 20 },
}

const smallest = (files: (Bytes | undefined)[]): Bytes | undefined =>
  files
    .filter((file) => file !== undefined)
    .reduce<Bytes | undefined>(
      (best, file) => (best && best.length <= file.length ? best : file),
      undefined,
    )

/** Below this many bytes, a lower quality can make a JPG or WebP larger: 1 × 1 pixel does. */
const tiny = 16_000

/** From here on, only stronger ones. */
const strengths: readonly Strength[] = ["light", "balanced", "strong"]

type Squeezed = { bytes: Bytes; kept: boolean }

/** Writing a PNG anew costs nothing, so a damaged one is treated like one on its side. */
const isAnew = ({ sideways = false, damaged = false }: Image): boolean => sideways || damaged

/** A PNG without loss: the original packed more tightly, or its picture written anew. */
const pack = async (image: Image, { encode, repack }: Tools): Promise<Bytes> => {
  const { pixels, original } = image
  if (!isAnew(image)) return repack(original)
  const bytes = await encode(pixels, { format: "png" })
  if (bytes === undefined) throw new Error("The picture couldn't be written.")
  return bytes
}

/**
 * A PNG is packed more tightly first, which changes no pixel, so every byte it saves is welcome.
 * Losing colors has to beat that. A list of 128 can make a larger file than one of 256, so a strong
 * setting tries both.
 */
const squeezePng = async (image: Image, strength: Strength, tools: Tools): Promise<Squeezed> => {
  const { pixels, original } = image
  const { encode } = tools
  const packed = await pack(image, tools)
  const anew = isAnew(image)
  const exact = anew || packed.length < original.length ? packed : original
  const lists = { light: [], balanced: [colors.balanced], strong: [colors.balanced, colors.strong] }
  const reduced = smallest(
    await Promise.all(
      (image.unclear && !anew ? [] : lists[strength]).map((list) =>
        encode(pixels, { format: "png", colors: list }),
      ),
    ),
  )
  return reduced && reduced.length < exact.length * worthwhile
    ? { bytes: reduced, kept: false }
    : { bytes: exact, kept: !anew }
}

const squeeze = async (image: Image, strength: Strength, tools: Tools): Promise<Squeezed> => {
  const { kind, pixels, original, sideways, damaged } = image
  if (kind.format === "png") return squeezePng(image, strength, tools)
  const { format } = kind
  const { encode } = tools
  const at = (wanted: Strength): Recipe =>
    format === "jpeg" && wanted === "light"
      ? // Red letters on a photo stay as sharp as they were. The stronger settings soften them.
        { format, quality: quality.light, chroma: chromaOf(original) }
      : { format, quality: quality[wanted] }
  const write = async (): Promise<Bytes | undefined> => {
    const own = await encode(pixels, at(strength))
    if (own === undefined || own.length >= tiny) return own
    const lighter = strengths.filter((other) => quality[other] > quality[strength])
    const others = lighter.map((other) => encode(pixels, at(other)))
    return smallest([own, ...(await Promise.all(others))])
  }
  const lossy = async (): Promise<Bytes | undefined> => {
    // Flat graphics often get smaller without loss, where a lossy file would also blur them.
    const lossless =
      format === "webp" && kind.lossless
        ? await encode(pixels, { format: "webp", quality: "lossless" })
        : undefined
    if (lossless && strength === "light") return lossless
    return smallest([lossless, await write()])
  }

  const result = await lossy()
  // There is no original to keep if it is damaged, so anything that is smaller will do.
  const most = damaged ? original.length : original.length * worthwhile
  if (result && (sideways || result.length < most)) return { bytes: result, kept: false }
  const stronger = strengths[strengths.indexOf(strength) + 1]
  if (damaged && stronger) return squeeze(image, stronger, tools)
  return { bytes: original, kept: true }
}

type Try = { size: number; bytes: Bytes } & Size

/** The sharpest settings that are tried for a limit, and those below which pixels go instead. */
const best = 90
const least = 50

const fitLimit = async (
  image: Image,
  limit: number,
  tools: Tools,
): Promise<Try & { kept: boolean }> => {
  const { kind, pixels, original, sideways = false, damaged = false } = image
  const { encode, scale } = tools
  const { width, height } = pixels
  const sized = (bytes: Bytes, size: Size = pixels): Try => ({
    size: bytes.length,
    bytes,
    width: size.width,
    height: size.height,
  })
  if (original.length <= limit && !sideways) {
    if (!damaged) return { ...sized(original), kept: true }
    if (kind.format !== "png") {
      const { bytes, kept } = await squeeze(image, "light", tools)
      return { ...sized(bytes), kept }
    }
  }
  if (kind.format === "png") {
    const packed = await pack(image, tools)
    if (packed.length <= limit) return { ...sized(packed), kept: !isAnew(image) }
  }

  const write = async (part: Pixels, setting: number): Promise<Try> => {
    const recipe: Recipe =
      kind.format === "png"
        ? { format: "png", colors: { ...colors.balanced, least: 0 } }
        : { format: kind.format, quality: setting }
    const bytes = await encode(part, recipe)
    if (bytes === undefined) throw new Error("The picture couldn't be written.")
    return sized(bytes, part)
  }

  // Turning a picture that was saved without loss needn't cost it anything.
  if (sideways && kind.format === "webp" && kind.lossless) {
    const bytes = await encode(pixels, { format: "webp", quality: "lossless" })
    if (bytes && bytes.length <= limit) return { ...sized(bytes), kept: false }
  }

  const sizeAt = (share: number, round = Math.round): Size => ({
    width: Math.max(1, round(width * share)),
    height: Math.max(1, round(height * share)),
  })
  // A lossy PNG needs a list of colors, which only a picture of at most `paletteArea` can get.
  const top = kind.format === "png" ? Math.min(1, Math.sqrt(paletteArea / (width * height))) : 1
  const widest = top < 1 ? scale(pixels, sizeAt(top, Math.floor)) : pixels

  // The lowest quality comes first. If even that is too big, there is no use in trying better ones.
  const rough = await write(widest, least)
  if (rough.size <= limit) {
    if (kind.format === "png") return { ...rough, kept: false }
    const full = await write(pixels, best)
    if (full.size <= limit) return { ...full, kept: false }
    const range = { low: least, best: rough, high: best, over: full.size, limit }
    return { ...(await fit(range, (setting) => write(pixels, setting))), kept: false }
  }

  // Fewer pixels in decent quality look better than all of them in a bad one.
  const shrink = (share: number): Promise<Try> =>
    write(scale(pixels, sizeAt(share)), quality.balanced)
  const start = top * Math.min(0.9, Math.sqrt(limit / rough.size) * 0.9)
  const small = await descend(shrink, start, limit)
  if (small.size > limit) return { ...small, kept: false }
  const range = { low: small.share, best: small, high: top, over: rough.size, limit }
  return { ...(await fit(range, shrink, 4)), kept: false }
}

/** Fewer pixels, until the file fits or there is next to nothing left to look at. */
const descend = async (
  shrink: (share: number) => Promise<Try>,
  share: number,
  limit: number,
): Promise<Try & { share: number }> => {
  const result = await shrink(share)
  if (result.size <= limit || Math.max(result.width, result.height) < 32) {
    return { ...result, share }
  }
  return descend(shrink, share * Math.min(0.8, Math.sqrt(limit / result.size)), limit)
}

/** Makes a file smaller in its own format. The result is never larger than what came in. */
export const compress = async (image: Image, goal: Goal, tools: Tools): Promise<Compressed> => {
  const { width, height } = image.pixels
  const finish = (bytes: Bytes, size: Size, kept: boolean): Compressed => ({
    format: image.kind.format,
    blob: new Blob([bytes], { type: types[image.kind.format] }),
    width: size.width,
    height: size.height,
    kept,
    fits: !("limit" in goal) || bytes.length <= goal.limit,
  })
  if ("limit" in goal) {
    const { bytes, kept, ...size } = await fitLimit(image, goal.limit, tools)
    return finish(bytes, size, kept)
  }
  const { bytes, kept } = await squeeze(image, goal.strength, tools)
  return finish(bytes, { width, height }, kept)
}
