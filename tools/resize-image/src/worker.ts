import type { Made } from "@trustytoolkit/image/batch/protocol"
import { serve } from "@trustytoolkit/image/batch/serve"
import { clean, isBrighter, isVeiled } from "@trustytoolkit/image/clean"
import { encode, load } from "@trustytoolkit/image/encode"
import { isSideways } from "@trustytoolkit/image/metadata"
import { reopen } from "@trustytoolkit/image/open"
import { strips, type Size } from "@trustytoolkit/image/pixels"
import { isRich } from "@trustytoolkit/image/rich"
import { scale } from "@trustytoolkit/image/scale"

import { resize } from "./resize.ts"

// All that any image may need, so that what the page asks the server for says nothing about it.
const loadAll = () => load(["jpeg", "webp", "png", "palette"])

serve(
  async (file: File, size: Size): Promise<Made> => {
    const source = await reopen(file)
    const { bytes, kind, bitmap, adjusted } = source
    const { width, height } = bitmap
    try {
      // Only a file that keeps its size can be handed back, and cleaning a large one takes seconds.
      const isKept =
        size.width === width && size.height === height && !isSideways(bytes, kind.format)
      const original = isKept ? await clean(bytes, kind.format) : undefined
      const result = await resize({ kind, width, height, bytes: bytes.length, original }, size, {
        encode,
        scale: (to) => scale({ width, height }, strips(bitmap), to),
      })
      return {
        ...result,
        dimmed: isBrighter(bytes, kind.format),
        renewed: isKept && original === undefined,
        veiled: original !== undefined && isVeiled(bytes, kind.format),
        adjusted: adjusted && original === undefined,
        reduced: original === undefined && (await isRich(bytes, kind.format)),
      }
    } finally {
      bitmap.close()
    }
  },
  { loadAll },
)
