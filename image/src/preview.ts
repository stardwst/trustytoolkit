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

/** A copy to show on the page, so that a large photo isn't in memory there as well. */
export const shrink = (bitmap: ImageBitmap): ImageBitmap => {
  const share = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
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
