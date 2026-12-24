type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const fill = (brush: Brush) => {
  brush.fillStyle = "rgb(12, 130, 240)"
  brush.fillRect(0, 0, 16, 16)
}

const put = (brush: Brush) => {
  const data = Uint8ClampedArray.from({ length: 1024 }, (_, at) => [12, 130, 240, 255][at % 4] ?? 0)
  brush.putImageData(new ImageData(data, 16, 16), 0, 0)
}

/** Whether a canvas of 16 by 16 pixels gives back what is drawn on it, and not noise. */
const isTrue = (brush: Brush, draw = fill): boolean => {
  draw(brush)
  const { data } = brush.getImageData(0, 0, 16, 16)
  // Some change a color by next to nothing, which nobody can see.
  return data.every((value, index) => Math.abs(value - ([12, 130, 240, 255][index % 4] ?? 0)) < 3)
}

/**
 * What keeps a tool from working on pictures off the page, if anything does:
 *
 * - `unsupported`: the browser is too old to have a canvas there.
 * - `blocked`: it answers with noise, to resist tracking. That would end up in the picture.
 *
 * Firefox can be set to fit all colors to the screen. That looks like noise too, but only changes what is
 * drawn with a color. A tool that never does that is fine with `pixelsOnly`.
 */
export const canvasProblem = (pixelsOnly = false): "unsupported" | "blocked" | undefined => {
  if (!("OffscreenCanvas" in globalThis)) return "unsupported"
  const brush = new OffscreenCanvas(16, 16).getContext("2d")
  if (brush === null) return "unsupported"
  return isTrue(brush, pixelsOnly ? put : fill) ? undefined : "blocked"
}

/** Whether a canvas of the page itself, which every browser has, gives back what is drawn on it. */
export const canReadPageCanvas = (): boolean => {
  const brush = Object.assign(document.createElement("canvas"), {
    width: 16,
    height: 16,
  }).getContext("2d")
  return brush !== null && isTrue(brush)
}
