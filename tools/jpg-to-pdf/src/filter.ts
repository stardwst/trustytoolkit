import type { Bytes } from "./picture.ts"

const channels = 3
/** PNG's name for storing each row as its difference from the one above, which deflates better. */
const up = 2

/**
 * Turns a canvas's pixels into the rows that `Picture` calls `rows`. `above` is the row before the
 * first one, empty at the top of an image. Gives the last row back for the next call.
 */
export const filterRows = (
  pixels: Uint8ClampedArray,
  width: number,
  above: Uint8Array = new Uint8Array(width * channels),
): { rows: Bytes; last: Bytes } => {
  const length = width * channels
  const height = pixels.length / (width * 4)
  const rows = new Uint8Array(height * (length + 1))
  const last = new Uint8Array(above)
  let from = 0
  let to = 0
  for (let y = 0; y < height; y += 1) {
    rows[to] = up
    to += 1
    for (let x = 0; x < length; x += channels) {
      for (let channel = 0; channel < channels; channel += 1) {
        const value = pixels[from + channel] ?? 0
        rows[to] = value - (last[x + channel] ?? 0)
        last[x + channel] = value
        to += 1
      }
      // The fourth is opacity, and the canvas is opaque.
      from += 4
    }
  }
  return { rows, last }
}
