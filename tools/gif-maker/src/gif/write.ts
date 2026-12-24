import type { Size } from "@trustytoolkit/image/pixels"

import { writer, type Bytes } from "./bytes.ts"
import { compress } from "./lzw.ts"

/** Colors as `0xBBGGRR`, which is how the four bytes of a pixel read as one number. */
export type Colors = ArrayLike<number>

export type Area = Size & { left: number; top: number }

/** Index 0 always means that nothing is drawn there. Colors are counted from 1. */
export const nothing = 0

/** What the 256 indices of a frame leave for colors. */
export const mostColors = 255

/** One picture of the GIF as it is stored, but for its pixels. */
export type Frame = Area & {
  /** Its own colors. Without them, it takes those that all share. */
  colors: Colors | undefined
  /** How many of the shared colors there were when this frame was made. */
  shared: number
  /** How long it is shown, in hundredths of a second. */
  time: number
  /** Whether its area becomes see-through before the next frame, or stays as it is. */
  cleared: boolean
}

/** How many bits it takes to tell so many colors and `nothing` apart. */
const bitsFor = (colors: number): number => Math.max(1, Math.ceil(Math.log2(colors + 1)))

const tableOf = (colors: Colors): Bytes => {
  const table = new Uint8Array(3 << bitsFor(colors.length))
  for (let index = 0; index < colors.length; index += 1) {
    const color = colors[index]!
    table.set([color & 255, (color >> 8) & 255, color >> 16], (index + 1) * 3)
  }
  return table
}

/**
 * How the file begins. `plays` says how often the pictures are shown, and is 0 if they never stop.
 */
export const head = ({ width, height }: Size, shared: Colors, plays: number): Bytes => {
  const out = writer()
  out.all(Array.from("GIF89a", (letter) => letter.charCodeAt(0)))
  out.short(width)
  out.short(height)
  const bits = bitsFor(shared.length)
  // The table is there even if nothing is in it, as some programs expect one. The 7 says that the pictures
  // had 8 bits for each color.
  out.byte(0x80 | (7 << 4) | (bits - 1))
  out.byte(nothing)
  out.byte(0)
  out.all(tableOf(shared))
  if (plays !== 1) {
    // Netscape 2 brought this, and everything reads it. It counts how often to start over.
    out.all([0x21, 0xff, 11])
    out.all(Array.from("NETSCAPE2.0", (letter) => letter.charCodeAt(0)))
    out.all([3, 1])
    out.short(plays === 0 ? 0 : plays - 1)
    out.byte(0)
  }
  return out.done()
}

/** A picture with the index of a color for each pixel, or `nothing`. */
export const frame = (picture: Frame, indices: Uint8Array): Bytes => {
  const { left, top, width, height, colors, shared, time, cleared } = picture
  const out = writer(Math.max(1024, indices.length >> 2))
  out.all([0x21, 0xf9, 4, ((cleared ? 2 : 1) << 2) | 1])
  out.short(time)
  out.all([nothing, 0, 0x2c])
  for (const value of [left, top, width, height]) out.short(value)
  const bits = bitsFor(colors?.length ?? shared)
  out.byte(colors ? 0x80 | (bits - 1) : 0)
  if (colors) out.all(tableOf(colors))
  compress(indices, Math.max(2, bits), out)
  return out.done()
}

export const tail: Bytes = Uint8Array.of(0x3b)
