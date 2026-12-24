import { isHeic } from "@trustytoolkit/image/heic"
import { open } from "@trustytoolkit/image/open"
import { strips } from "@trustytoolkit/image/pixels"
import { shrink } from "@trustytoolkit/image/preview"
import { serve } from "@trustytoolkit/utils/worker"

import { colorIn, reach, span, type Jobs, type Patch } from "./jobs.ts"
import { mainColors, shadesIn } from "./palette.ts"
import type { Point } from "./point.ts"
import { short } from "./shape.ts"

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
    const source = await open(file, { exact: true })
    if ("problem" in source) {
      const { problem } = source
      return { problem: problem === "format" && (await isHeic(file)) ? "heic" : problem }
    }
    const { bitmap, adjusted } = source
    try {
      const { width, height } = bitmap
      const spots = mainColors(shadesIn(strips(bitmap), bitmap))
      // Read again, so that each is what people get when they go there, also if it is partly see-through.
      const colors = spots.map(({ left, top }) => {
        const color = colorIn(look(bitmap, { left, top }))
        return { left, top, color }
      })
      const middle = { left: Math.floor(width / 2), top: Math.floor(height / 2) }
      const patch = look(bitmap, colors[0] ?? middle)
      // Twice as many pixels as a long picture gets on the page, for a sharp screen.
      const preview = shrink(bitmap, short * 2)
      picture = bitmap
      return { width, height, preview, colors, patch, adjusted }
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
