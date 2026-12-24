import type { Counts } from "./quantize.ts"

const slots = 1 << 18
const rgb = 0xffffff

/** The first six bits of red, green and blue. */
const cellOf = (color: number): number =>
  ((color >> 2) & 63) | ((color >> 4) & 0xfc0) | ((color >> 6) & 0x3f000)

/** Counts each color, or gives up once there are more than `most`. */
const exactly = (pixels: Uint32Array, drawn: Uint8Array, most: number): Counts | undefined => {
  // Holds the place of a color in the lists, counted from 1.
  const table = new Uint32Array(slots)
  const colors = new Uint32Array(most)
  const counts = new Uint32Array(most)
  let length = 0
  for (let at = 0; at < pixels.length; at += 1) {
    if (drawn[at] === 0) continue
    const color = pixels[at]! & rgb
    let slot = Math.imul(color, 0x9e3779b1) >>> 14
    while (table[slot] !== 0 && colors[table[slot]! - 1] !== color) slot = (slot + 1) % slots
    if (table[slot] === 0) {
      if (length === most) return undefined
      colors[length] = color
      length += 1
      table[slot] = length
    }
    counts[table[slot]! - 1]! += 1
  }
  return { colors: colors.slice(0, length), counts: counts.slice(0, length) }
}

/** Puts colors together that differ only in the last two bits of red, green and blue. */
const roughly = (pixels: Uint32Array, drawn: Uint8Array): Counts => {
  const sums = new Float64Array(slots * 3)
  const all = new Uint32Array(slots)
  for (let at = 0; at < pixels.length; at += 1) {
    if (drawn[at] === 0) continue
    const color = pixels[at]!
    const cell = cellOf(color)
    sums[cell * 3]! += color & 255
    sums[cell * 3 + 1]! += (color >> 8) & 255
    sums[cell * 3 + 2]! += (color >> 16) & 255
    all[cell]! += 1
  }
  const cells: number[] = []
  all.forEach((count, cell) => count > 0 && cells.push(cell))
  const middle = (cell: number, part: number) => Math.round(sums[cell * 3 + part]! / all[cell]!)
  return {
    colors: Uint32Array.from(
      cells,
      (cell) => middle(cell, 0) | (middle(cell, 1) << 8) | (middle(cell, 2) << 16),
    ),
    counts: Uint32Array.from(cells, (cell) => all[cell]!),
  }
}

/** The colors of the pixels that are drawn. If there are more than `most`, close ones count as one. */
export const count = (pixels: Uint32Array, drawn: Uint8Array, most: number): Counts =>
  exactly(pixels, drawn, most) ?? roughly(pixels, drawn)

/** The colors of several pictures together. */
export const merge = (pictures: Counts[]): Counts => {
  const all = new Map<number, number>()
  for (const { colors, counts } of pictures) {
    colors.forEach((color, at) => all.set(color, (all.get(color) ?? 0) + counts[at]!))
  }
  return { colors: Uint32Array.from(all.keys()), counts: Uint32Array.from(all.values()) }
}
