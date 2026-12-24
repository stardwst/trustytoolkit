import type { Size } from "@trustytoolkit/image/pixels"

import { matcher } from "./quantize.ts"

/** Which pixels of an area need a color. The others stay as they are. */
export type Task = Size & {
  /** The color of each pixel, as `0xBBGGRR`. */
  pixels: Uint32Array
  /** 1 where a pixel is to be drawn. */
  drawn: Uint8Array
}

/** Gives each pixel the color that is closest to its own. */
export const plain = ({ pixels, drawn }: Task, colors: readonly number[]): Uint8Array => {
  const match = matcher(colors)
  return drawn.map((isDrawn, at) => (isDrawn ? match(pixels[at]! & 0xffffff) : 0))
}

const within = (value: number): number => Math.min(255, Math.max(0, value))

/**
 * Passes on what a pixel's color is off by to those around it, so that dots of two colors look like one
 * that is missing. This is how Robert Floyd and Louis Steinberg did it, turning around with each row.
 */
export const diffuse = (task: Task, colors: readonly number[]): Uint8Array => {
  const { pixels, drawn, width, height } = task
  const match = matcher(colors)
  const indices = new Uint8Array(pixels.length)
  // What this row and the one below still have to make up for, with room for a pixel on either side.
  let here = new Float32Array((width + 2) * 3)
  let below = new Float32Array((width + 2) * 3)
  for (let y = 0; y < height; y += 1) {
    const step = y % 2 === 0 ? 1 : -1
    for (let left = 0; left < width; left += 1) {
      const x = step === 1 ? left : width - 1 - left
      const at = y * width + x
      if (drawn[at] === 0) continue
      const place = (x + 1) * 3
      const pixel = pixels[at]!
      const red = within((pixel & 255) + here[place]!)
      const green = within(((pixel >> 8) & 255) + here[place + 1]!)
      const blue = within(((pixel >> 16) & 255) + here[place + 2]!)
      const index = match(Math.round(red) | (Math.round(green) << 8) | (Math.round(blue) << 16))
      indices[at] = index
      const color = colors[index - 1]!
      const off = [red - (color & 255), green - ((color >> 8) & 255), blue - (color >> 16)]
      for (let part = 0; part < 3; part += 1) {
        const sixteenth = off[part]! / 16
        here[place + step * 3 + part]! += sixteenth * 7
        below[place - step * 3 + part]! += sixteenth * 3
        below[place + part]! += sixteenth * 5
        below[place + step * 3 + part]! += sixteenth
      }
    }
    ;[here, below] = [below, here]
    below.fill(0)
  }
  return indices
}
