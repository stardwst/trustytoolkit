/**
 * Whether a canvas gives back what was drawn on it. Browsers set to resist tracking answer with noise
 * instead, which would end up in the picture, and some browsers have no canvas for work off the page.
 */
export const canReadCanvas = (): boolean => {
  if (!("OffscreenCanvas" in globalThis)) return false
  const brush = new OffscreenCanvas(16, 16).getContext("2d")
  if (brush === null) return false
  brush.fillStyle = "rgb(12, 130, 240)"
  brush.fillRect(0, 0, 16, 16)
  const { data } = brush.getImageData(0, 0, 16, 16)
  // Some change a color by next to nothing, which nobody can see.
  return data.every((value, index) => Math.abs(value - ([12, 130, 240, 255][index % 4] ?? 0)) < 3)
}
