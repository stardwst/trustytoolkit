import { serve } from "@trustytoolkit/image/batch/serve"
import { clean, isBrighter } from "@trustytoolkit/image/clean"
import { encode, repack } from "@trustytoolkit/image/encode"
import { MakeError } from "@trustytoolkit/image/failure"
import { isSideways } from "@trustytoolkit/image/metadata"
import { reopen } from "@trustytoolkit/image/open"
import { pixelsOf } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"

import { compress, type Compressed, type Goal } from "./compress.ts"

serve(async (file: File, goal: Goal): Promise<Compressed> => {
  const source = await reopen(file)
  const { bytes, kind, bitmap } = source
  const pixels = pixelsOf(bitmap)
  bitmap.close()
  const original = await clean(bytes, kind.format)
  // Writing a PNG anew costs nothing, so one that can't be cleaned is treated like one on its side.
  const sideways =
    isSideways(bytes, kind.format) || (original === undefined && kind.format === "png")
  const result = await compress({ kind, pixels, original: original ?? bytes, sideways }, goal, {
    encode,
    repack,
    scale: (image, size) => scale(image, [{ ...image, top: 0 }], size),
  })
  // The page says that metadata is gone, so a file that still has it isn't handed back.
  if (original === undefined && result.kept) throw new MakeError("metadata")
  return { ...result, dimmed: isBrighter(bytes, kind.format) }
})
