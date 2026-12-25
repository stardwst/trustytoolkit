import { serve } from "../batch/serve.ts"
import { clean, isBrighter, isVeiled } from "../clean/clean.ts"
import { loadDecoder } from "../converter/decodeJpeg.ts"
import { encode, load, repack, type Codec } from "../encode.ts"
import { MakeError } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { isSideways } from "../metadata.ts"
import { reopen } from "../open.ts"
import { pixelsOf } from "../pixels.ts"
import { scale } from "../scale.ts"
import { colorsIn, withProfile } from "./colors.ts"
import { compress, type Compressed, type Goal } from "./compress.ts"
import { isAgreed, isPackable } from "./packable.ts"

/** What each format may need. A PNG with fewer colors is packed like any other. */
const codecsOf: Record<Format, Codec[]> = {
  jpeg: ["jpeg"],
  webp: ["webp"],
  png: ["png", "palette"],
}

const make = async (file: File, goal: Goal): Promise<Compressed> => {
  const { bytes, kind, bitmap, adjusted } = await reopen(file)
  const { format } = kind
  const canvas = pixelsOf(bitmap)
  bitmap.close()
  const original = await clean(bytes, format)
  const damaged = original === undefined
  const { own, loss } = await colorsIn(bytes, format, original)
  const sideways = isSideways(bytes, format)
  const image = {
    kind,
    pixels: own?.pixels ?? canvas,
    original: original ?? bytes,
    sideways,
    damaged,
    unclear: format === "png" && original !== undefined && !isAgreed(original),
  }
  const made = await compress(image, goal, {
    encode: async (part, recipe) => {
      const coded = await encode(part, recipe)
      return coded && own ? withProfile(coded, format, own.profile) : coded
    },
    repack: async (png) => (isPackable(png) ? repack(png) : png),
    scale: (part, size) => scale(part, [{ ...part, top: 0 }], size),
  })
  // The page says that metadata is gone, so a file that still has it isn't handed back.
  if (damaged && made.kept) throw new MakeError("metadata")
  return {
    ...made,
    loss: made.kept ? undefined : adjusted && own === undefined ? "screen" : loss,
    dimmed: isBrighter(bytes, format),
    renewed: damaged && !sideways,
    veiled: made.kept && isVeiled(bytes, format),
  }
}

/** Runs in a tool's worker, for images in these formats. */
export const serveCompressor = (formats: readonly Format[]): void => {
  const codecs = formats.flatMap((format) => codecsOf[format])
  const loadAll = () =>
    Promise.allSettled([load(codecs), ...(formats.includes("jpeg") ? [loadDecoder()] : [])])
  serve(make, { loadAll, formats })
}
