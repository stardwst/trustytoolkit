import { open } from "@trustytoolkit/image/open"
import { strips } from "@trustytoolkit/image/pixels"
import { shrink } from "@trustytoolkit/image/preview"
import { serve } from "@trustytoolkit/utils/worker"

import { reach, span, type Jobs, type Patch } from "./jobs.ts"
import { mainColors, shadesIn } from "./palette.ts"
import type { Point } from "./point.ts"

/** The picture stays open, as opening a large one for each look would take seconds. */
let picture: ImageBitmap | undefined

const lens = () => {
  const brush = new OffscreenCanvas(span, span).getContext("2d", { willReadFrequently: true })
  if (brush === null) throw new Error("There is no canvas to look at the picture with.")
  return brush
}

const look = (bitmap: ImageBitmap, { left, top }: Point): Patch => {
  const brush = lens()
  brush.drawImage(bitmap, reach - left, reach - top)
  return { left, top, data: brush.getImageData(0, 0, span, span).data }
}

serve({
  open: async (file) => {
    picture?.close()
    picture = undefined
    const source = await open(file)
    if ("problem" in source) return source
    const { bitmap } = source
    try {
      const { width, height } = bitmap
      const colors = mainColors(shadesIn(strips(bitmap), bitmap))
      const middle = { left: Math.floor(width / 2), top: Math.floor(height / 2) }
      const patch = look(bitmap, colors[0] ?? middle)
      const preview = shrink(bitmap)
      picture = bitmap
      return { width, height, preview, colors, patch }
    } catch {
      // It could be decoded, so what is missing is memory.
      bitmap.close()
      return { problem: "damaged" }
    }
  },
  look: async (point) => {
    if (picture === undefined) throw new Error("There is no picture to look at.")
    return look(picture, point)
  },
} satisfies Jobs)
