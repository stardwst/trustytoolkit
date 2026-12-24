import { serve } from "../batch/serve.ts"
import { encode, load, repack, type Codec } from "../encode.ts"
import { MakeError } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { clean, isSideways } from "../metadata.ts"
import { reopen } from "../open.ts"
import { pixelsOf } from "../pixels.ts"
import { scale } from "../scale.ts"
import { compress, type Compressed, type Goal } from "./compress.ts"

/** What each format may need. A PNG with fewer colors is packed like any other. */
const codecsOf: Record<Format, Codec[]> = {
  jpeg: ["jpeg"],
  webp: ["webp"],
  png: ["png", "palette"],
}

/** Runs in a tool's worker, for images in these formats. */
export const serveCompressor = (formats: readonly Format[]): void => {
  const codecs = formats.flatMap((format) => codecsOf[format])
  load(codecs)
  serve(async (file: File, goal: Goal): Promise<Compressed> => {
    load(codecs)
    const source = await reopen(file)
    const { bytes, kind, bitmap } = source
    const pixels = pixelsOf(bitmap)
    bitmap.close()
    const original = clean(bytes, kind.format)
    const sideways = isSideways(bytes, kind.format)
    const result = await compress({ kind, pixels, original: original ?? bytes, sideways }, goal, {
      encode,
      repack,
      scale: (image, size) => scale(image, [{ ...image, top: 0 }], size),
    })
    // The page says that metadata is gone, so a file that still has it isn't handed back.
    if (original === undefined && result.kept) throw new MakeError("metadata")
    return result
  }, formats)
}
