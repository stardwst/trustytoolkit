import { pngChunk } from "@trustytoolkit/image/chunk"

import type { Point } from "./glyphs.ts"
import type { Drawing } from "./layout.ts"

/** Shades of gray from 0, which is black, to 255. */
export type Raster = { width: number; height: number; data: Uint8Array<ArrayBuffer> }

/** Each pixel is looked at in 4 by 4 places, so that slanted strokes get smooth edges. */
const parts = 4

/** How far a place is from the line between two others, squared. */
const distance = ([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number => {
  const [across, down] = [bx - ax, by - ay]
  const length = across ** 2 + down ** 2
  const along = length === 0 ? 0 : ((x - ax) * across + (y - ay) * down) / length
  const share = Math.min(1, Math.max(0, along))
  return (ax + share * across - x) ** 2 + (ay + share * down - y) ** 2
}

const bitsIn = (value: number): number => {
  let count = 0
  for (let rest = value; rest > 0; rest &= rest - 1) count += 1
  return count
}

/** Marks which of a pixel's places a line covers. Lines may cross, so they can't just add up. */
const cover = (
  marks: Uint16Array,
  width: number,
  [from, to]: [Point, Point],
  radius: number,
): void => {
  const [left, right] = [Math.min(from[0], to[0]) - radius, Math.max(from[0], to[0]) + radius]
  const [top, bottom] = [Math.min(from[1], to[1]) - radius, Math.max(from[1], to[1]) + radius]
  for (let y = Math.floor(top); y < bottom; y += 1) {
    for (let x = Math.floor(left); x < right; x += 1) {
      for (let part = 0; part < parts ** 2; part += 1) {
        const place = [
          x + ((part % parts) + 0.5) / parts,
          y + (Math.floor(part / parts) + 0.5) / parts,
        ] as const
        if (distance(place, from, to) <= radius ** 2) marks[y * width + x]! |= 1 << part
      }
    }
  }
}

/** Draws a barcode with a module of so many pixels. Its bars begin and end between two pixels. */
export const draw = (drawing: Drawing, scale: number): Raster => {
  const [width, height] = [drawing.width * scale, drawing.height * scale]
  const data = new Uint8Array(width * height).fill(255)
  for (const bar of drawing.bars) {
    const start = bar.x * scale
    for (let y = bar.y * scale; y < (bar.y + bar.height) * scale; y += 1)
      data.fill(0, y * width + start, y * width + start + bar.width * scale)
  }
  if (drawing.strokes.length === 0) return { width, height, data }

  const marks = new Uint16Array(width * height)
  const large = ([x, y]: Point): Point => [x * scale, y * scale]
  for (const stroke of drawing.strokes) {
    stroke.slice(1).forEach((point, index) => {
      const line: [Point, Point] = [large(stroke[index] ?? point), large(point)]
      cover(marks, width, line, (drawing.weight * scale) / 2)
    })
  }
  marks.forEach((mark, index) => {
    if (mark !== 0) data[index] = Math.round((data[index] ?? 0) * (1 - bitsIn(mark) / parts ** 2))
  })
  return { width, height, data }
}

const deflate = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const numbers = (...values: number[]): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(values.length * 4)
  const view = new DataView(bytes.buffer)
  values.forEach((value, index) => view.setUint32(index * 4, value))
  return bytes
}

/**
 * A PNG in shades of gray that says how large to print it. It is written here and not by a canvas, as
 * some browsers answer with noise when a page reads one, and that could keep a code from scanning.
 */
export const toPng = async (
  drawing: Drawing,
  scale: number,
  millimeters: number,
): Promise<Blob> => {
  const { width, height, data } = draw(drawing, scale)
  // Each row begins with a byte for its filter, which is none.
  const rows = new Uint8Array((width + 1) * height)
  for (let y = 0; y < height; y += 1)
    rows.set(data.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  const dense = Math.round((scale * 1000) / millimeters)
  const signature = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  return new Blob(
    [
      signature,
      pngChunk("IHDR", Uint8Array.of(...numbers(width, height), 8, 0, 0, 0, 0)),
      // Pixels in a meter, across and down.
      pngChunk("pHYs", Uint8Array.of(...numbers(dense, dense), 1)),
      pngChunk("IDAT", await deflate(rows)),
      pngChunk("IEND", new Uint8Array()),
    ],
    { type: "image/png" },
  )
}
