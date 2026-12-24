import type { Made } from "@trustytoolkit/image/batch/protocol"
import { serve } from "@trustytoolkit/image/batch/serve"
import { encode, load } from "@trustytoolkit/image/encode"
import { clean, isSideways } from "@trustytoolkit/image/metadata"
import { reopen } from "@trustytoolkit/image/open"
import { strips, type Size } from "@trustytoolkit/image/pixels"
import { scale } from "@trustytoolkit/image/scale"

import { resize } from "./resize.ts"

// All that any image may need, so that what the page asks the server for says nothing about it.
const loadAll = () => load(["jpeg", "webp", "png", "palette"])

serve(
  async (file: File, size: Size): Promise<Made> => {
    const source = await reopen(file)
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
  },
  { loadAll },
)
