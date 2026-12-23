import { serve } from "./batch/serve.ts"
import { compress, type Compressed, type Goal } from "./compress.ts"
import { encode, repack } from "./image/encode.ts"
import { clean, isSideways } from "./image/metadata.ts"
import { open } from "./image/open.ts"
import { pixelsOf } from "./image/pixels.ts"
import { scale } from "./image/scale.ts"

serve(async (file: File, goal: Goal): Promise<Compressed> => {
  const source = await open(file)
  if ("problem" in source) throw new Error("The file has changed since it was checked.")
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
  if (original === undefined && result.kept) throw new Error("The metadata can't be taken out.")
  return result
})
