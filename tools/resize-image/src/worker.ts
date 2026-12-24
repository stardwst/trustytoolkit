import type { Made } from "@trustytoolkit/image/batch/protocol"
import { serve } from "@trustytoolkit/image/batch/serve"
import { clean, isBrighter } from "@trustytoolkit/image/clean"
import { encode } from "@trustytoolkit/image/encode"
import { isSideways } from "@trustytoolkit/image/metadata"
import { reopen } from "@trustytoolkit/image/open"
import { strips, type Size } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"

import { resize } from "./resize.ts"

serve(async (file: File, size: Size): Promise<Made> => {
  const source = await reopen(file)
  const { bytes, kind, bitmap } = source
  const { width, height } = bitmap
  try {
    const original = isSideways(bytes, kind.format) ? undefined : await clean(bytes, kind.format)
    const result = await resize({ kind, width, height, bytes: bytes.length, original }, size, {
      encode,
      scale: (to) => scale({ width, height }, strips(bitmap), to),
    })
    return { ...result, dimmed: isBrighter(bytes, kind.format) }
  } finally {
    bitmap.close()
  }
})
