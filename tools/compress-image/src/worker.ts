import { serve } from "@trustytoolkit/image/batch/serve"
import { clean, isBrighter, isVeiled } from "@trustytoolkit/image/clean"
import { encode, repack } from "@trustytoolkit/image/encode"
import { MakeError } from "@trustytoolkit/image/failure"
import { isSideways } from "@trustytoolkit/image/metadata"
import { reopen } from "@trustytoolkit/image/open"
import { pixelsOf } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"

import { compress, type Compressed, type Goal } from "./compress.ts"
import { isAgreed, isPackable } from "./packable.ts"

serve(async (file: File, goal: Goal): Promise<Compressed> => {
  const source = await reopen(file)
  const { bytes, kind, bitmap } = source
  const pixels = pixelsOf(bitmap)
  bitmap.close()
  const original = await clean(bytes, kind.format)
  const input = {
    kind,
    pixels,
    original: original ?? bytes,
    sideways: isSideways(bytes, kind.format),
    damaged: original === undefined,
    unclear: kind.format === "png" && original !== undefined && !isAgreed(original),
  }
  const result = await compress(input, goal, {
    encode,
    repack: async (png) => (isPackable(png) ? repack(png) : png),
    scale: (image, size) => scale(image, [{ ...image, top: 0 }], size),
  })
  // The page says that metadata is gone, so a file that still has it isn't handed back.
  if (input.damaged && result.kept) throw new MakeError("metadata")
  return {
    ...result,
    dimmed: isBrighter(bytes, kind.format),
    renewed: input.damaged && !input.sideways,
    veiled: result.kept && isVeiled(bytes, kind.format),
  }
})
