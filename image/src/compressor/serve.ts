import { serve } from "../batch/serve.ts"
import { loadDecoder } from "../converter/decodeJpeg.ts"
import { isWholeStill } from "../converter/decodePng.ts"
import { encode, load, repack, type Codec } from "../encode.ts"
import { MakeError } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { clean, isSideways } from "../metadata.ts"
import { reopen } from "../open.ts"
import { pixelsOf } from "../pixels.ts"
import { scale } from "../scale.ts"
import { colorsIn, withProfile } from "./colors.ts"
import { compressOrMend, type Compressed, type Goal } from "./compress.ts"

/** What each format may need. A PNG with fewer colors is packed like any other. */
const codecsOf: Record<Format, Codec[]> = {
  jpeg: ["jpeg"],
  webp: ["webp"],
  png: ["png", "palette"],
}

/** Runs in a tool's worker, for images in these formats. */
export const serveCompressor = (formats: readonly Format[]): void => {
  const codecs = formats.flatMap((format) => codecsOf[format])
  const loadAll = () =>
    Promise.allSettled([load(codecs), ...(formats.includes("jpeg") ? [loadDecoder()] : [])])
  serve(
    async (file: File, goal: Goal): Promise<Compressed> => {
      const source = await reopen(file)
      const { bytes, kind, bitmap } = source
      const { own, loss } = await colorsIn(bytes, kind.format)
      const pixels = own?.pixels ?? pixelsOf(bitmap)
      bitmap.close()
      const original = clean(bytes, kind.format)
      const sideways = isSideways(bytes, kind.format)
      const image = { kind, pixels, original: original ?? bytes, sideways }
      const made = await compressOrMend(image, goal, {
        encode: async (part, recipe) => {
          const coded = await encode(part, recipe)
          return coded && own ? withProfile(coded, kind.format, own.profile) : coded
        },
        repack,
        isWhole: isWholeStill,
        scale: (part, size) => scale(part, [{ ...part, top: 0 }], size),
      })
      const result = { ...made, loss: made.kept ? undefined : loss }
      // The page says that metadata is gone, so a file that still has it isn't handed back.
      if (original === undefined && result.kept) throw new MakeError("metadata")
      return result
    },
    { loadAll, formats },
  )
}
