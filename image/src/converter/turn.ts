import type { Picture } from "./picture.ts"

type Way = {
  /** Where the first pixel of the upright picture is, in shares of the last column and row. */
  from: [column: 0 | 1, row: 0 | 1]
  /** Whether what lies along a row of the upright picture stands in a column of this one. */
  crossed: boolean
}

/** Where to read from for each way of holding a camera, as EXIF counts them. */
const ways: Record<number, Way> = {
  2: { from: [1, 0], crossed: false },
  3: { from: [1, 1], crossed: false },
  4: { from: [0, 1], crossed: false },
  5: { from: [0, 0], crossed: true },
  6: { from: [0, 1], crossed: true },
  7: { from: [1, 1], crossed: true },
  8: { from: [1, 0], crossed: true },
}

/** Turns a picture upright by moving its pixels, so that each stays exactly what it was. */
export const turnUpright = (picture: Picture, orientation: number): Picture => {
  const way = ways[orientation]
  if (way === undefined) return picture
  const { pixels, width, height, stride } = picture
  const { from, crossed } = way
  const size = crossed ? { width: height, height: width } : { width, height }
  // Four bytes make a pixel, so that they move as one.
  const source = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4)
  const target = new Uint32Array(width * height)
  const line = stride / 4
  const toColumn = from[0] === 0 ? 1 : -1
  const toRow = from[1] === 0 ? line : -line
  const [along, down] = crossed ? [toRow, toColumn] : [toColumn, toRow]
  const first = from[0] * (width - 1) + from[1] * (height - 1) * line
  let to = 0
  for (let y = 0; y < size.height; y += 1) {
    let at = first + y * down
    for (let x = 0; x < size.width; x += 1) {
      target[to] = source[at] ?? 0
      to += 1
      at += along
    }
  }
  return { ...picture, ...size, stride: size.width * 4, pixels: new Uint8Array(target.buffer) }
}
