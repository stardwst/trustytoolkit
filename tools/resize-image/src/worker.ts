import type { Made } from "@trustytoolkit/compress-image/batch/protocol"
import { serve } from "@trustytoolkit/compress-image/batch/serve"
import { encode } from "@trustytoolkit/compress-image/image/encode"
import { clean, isSideways } from "@trustytoolkit/compress-image/image/metadata"
import { open } from "@trustytoolkit/compress-image/image/open"
import { strips, type Size } from "@trustytoolkit/compress-image/image/pixels"
import { scale } from "@trustytoolkit/compress-image/image/scale"

import { resize } from "./resize.ts"

serve(async (file: File, size: Size): Promise<Made> => {
  const source = await open(file)
  if ("problem" in source) throw new Error("The file has changed since it was checked.")
  const { bytes, kind, bitmap } = source
  const { width, height } = bitmap
  try {
    const original = isSideways(bytes, kind.format) ? undefined : clean(bytes, kind.format)
    return await resize({ kind, width, height, bytes: bytes.length, original }, size, {
      encode,
      scale: (to) => scale({ width, height }, strips(bitmap), to),
    })
  } finally {
    bitmap.close()
  }
})
