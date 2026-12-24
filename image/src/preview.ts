import type { Size } from "./pixels.ts"

const canvasOf = ({ width, height }: Size) => {
  const canvas = new OffscreenCanvas(width, height)
  const brush = canvas.getContext("2d")
  if (brush === null) throw new Error("There is no canvas to make a smaller picture with.")
  return { canvas, brush }
}

/** Enough for a wide page on a sharp screen. */
const longest = 1600

const scaled = (picture: Size, share: number): Size => ({
  width: Math.max(1, Math.round(picture.width * share)),
  height: Math.max(1, Math.round(picture.height * share)),
})

/** What a canvas on a page may have in all, so that a phone can show it, and on a side in Firefox. */
const area = 4_000_000
const side = 32_767

/** How much smaller a copy is. `short` is what the shorter side should keep, if there is room. */
export const shareOf = ({ width, height }: Size, short = 0): number => {
  const long = Math.max(width, height)
  const wanted = Math.max(longest / long, short / Math.min(width, height))
  return Math.min(1, wanted, Math.sqrt(area / (width * height)), side / long)
}

/** A copy to show on the page, so that a large photo isn't in memory there as well. */
export const shrink = (bitmap: ImageBitmap, short = 0): ImageBitmap => {
  const share = shareOf(bitmap, short)
  // In two steps, as some browsers skip pixels when they make a picture much smaller at once.
  const between = canvasOf(scaled(bitmap, Math.min(1, share * 2)))
  between.brush.imageSmoothingQuality = "high"
  between.brush.drawImage(bitmap, 0, 0, between.canvas.width, between.canvas.height)
  if (share === 1) return between.canvas.transferToImageBitmap()
  const { canvas, brush } = canvasOf(scaled(bitmap, share))
  brush.imageSmoothingQuality = "high"
  brush.drawImage(between.canvas, 0, 0, canvas.width, canvas.height)
  return canvas.transferToImageBitmap()
}
