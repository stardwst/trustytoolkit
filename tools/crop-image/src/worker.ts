import { clean, isBrighter, isVeiled } from "@trustytoolkit/image/clean"
import { encode } from "@trustytoolkit/image/encode"
import { reasonOf } from "@trustytoolkit/image/failure"
import { isHeic } from "@trustytoolkit/image/heic"
import { chromaOf } from "@trustytoolkit/image/jpeg"
import { isSideways } from "@trustytoolkit/image/metadata"
import { open, reopen } from "@trustytoolkit/image/open"
import type { Pixels } from "@trustytoolkit/image/pixels"
import { shrink } from "@trustytoolkit/image/preview"
import { isRich } from "@trustytoolkit/image/rich"
import { serve } from "@trustytoolkit/utils/worker"

import { crop } from "./crop.ts"
import { cut } from "./cut.ts"
import { isWhole } from "./frame.ts"
import type { Jobs } from "./jobs.ts"

/**
 * Loads what writes each format, always all of it and in this order. If only the one that a file
 * needs were loaded, the requests would tell the server what kind of file it is.
 */
const load = async (): Promise<void> => {
  const dot: Pixels = { width: 1, height: 1, data: new Uint8ClampedArray(4) }
  await encode(dot, { format: "jpeg", quality: 90 })
  await encode(dot, { format: "webp", quality: 90 })
  await encode(dot, { format: "png" })
}

// It is ready by the time the frame is set. What didn't come is asked for again when it is needed.
const loading = load().catch(() => {})

serve({
  open: async (file) => {
    const source = await open(file)
    if ("problem" in source) {
      const { problem } = source
      return { problem: problem === "format" && (await isHeic(file)) ? "heic" : problem }
    }
    const { bitmap, bytes, kind, adjusted } = source
    try {
      const { width, height } = bitmap
      const rich = await isRich(bytes, kind.format)
      return { width, height, preview: shrink(bitmap), lossy: !kind.lossless, rich, adjusted }
    } finally {
      bitmap.close()
    }
  },
  crop: async ({ file, area }) => {
    try {
      await loading
      await load()
      const { bytes, kind, bitmap } = await reopen(file)
      const { width, height } = bitmap
      try {
        // Only a file that stays whole can be handed back, and cleaning a large one takes seconds.
        const isKept = isWhole(area, { width, height }) && !isSideways(bytes, kind.format)
        const original = isKept ? await clean(bytes, kind.format) : undefined
        const chroma = kind.format === "jpeg" ? chromaOf(bytes) : 1
        const cropped = await crop(
          { kind, width, height, bytes: bytes.length, chroma, original },
          area,
          {
            encode,
            cut: (part) => cut(bitmap, part),
          },
        )
        return {
          ...cropped,
          dimmed: isBrighter(bytes, kind.format),
          renewed: isKept && original === undefined,
          veiled: original !== undefined && isVeiled(bytes, kind.format),
        }
      } finally {
        bitmap.close()
      }
    } catch (error) {
      return { failed: reasonOf(error) }
    }
  },
} satisfies Jobs)
