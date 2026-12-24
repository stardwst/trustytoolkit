import { pngChunk } from "@trustytoolkit/image/chunk"
import { plain } from "@trustytoolkit/image/clean/profile"
import { rowsOf, type Picture } from "@trustytoolkit/image/converter/picture"
import type { Loss, Output } from "@trustytoolkit/image/converter/protocol"

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const isPng = (bytes: Uint8Array): boolean =>
  signature.every((byte, index) => bytes[index] === byte)

/** Rows compressed at a time. The rest of the picture isn't copied until it is their turn. */
const strip = 64

const compress = (
  pull: (controller: ReadableStreamDefaultController<BufferSource>) => void,
): ReadableStream<Uint8Array> =>
  new ReadableStream<BufferSource>({ pull }, { highWaterMark: 0 }).pipeThrough(
    new CompressionStream("deflate"),
  )

const collect = async (
  stream: ReadableStream<Uint8Array>,
  use: (bytes: Uint8Array) => void,
): Promise<void> => {
  const reader = stream.getReader()
  for (;;) {
    // Each piece only exists once the one before it was taken.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read()
    if (done) return
    use(value)
  }
}

const profileChunk = async (profile: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  // A name, which nobody sees, its end, and a zero for the only way of compressing there is.
  const parts: number[] = [...new TextEncoder().encode("ICC profile"), 0, 0]
  const stream = compress((controller) => {
    controller.enqueue(profile)
    controller.close()
  })
  await collect(stream, (bytes) => bytes.forEach((byte) => parts.push(byte)))
  return pngChunk("iCCP", Uint8Array.from(parts))
}

const isOpaque = ({ width, height, pixels, stride }: Picture): boolean => {
  for (let row = 0; row < height; row += 1) {
    const end = row * stride + width * 4
    for (let at = row * stride + 3; at < end; at += 4) if (pixels[at] !== 255) return false
  }
  return true
}

/**
 * Takes the colors out from under pixels that are fully see-through. Nobody sees them, but they can be
 * a background that somebody erased.
 */
const clearHidden = (rows: Uint8ClampedArray<ArrayBuffer>): Uint8ClampedArray<ArrayBuffer> => {
  const result = new Uint8ClampedArray(rows)
  for (let at = 0; at < result.length; at += 4) {
    if (result[at + 3] === 0) result.fill(0, at, at + 3)
  }
  return result
}

const withoutAlpha = (rows: Uint8ClampedArray<ArrayBuffer>): Uint8ClampedArray<ArrayBuffer> => {
  const result = new Uint8ClampedArray((rows.length / 4) * 3)
  for (let from = 0, to = 0; from < rows.length; from += 4, to += 3) {
    result[to] = rows[from] ?? 0
    result[to + 1] = rows[from + 1] ?? 0
    result[to + 2] = rows[from + 2] ?? 0
  }
  return result
}

/** The neighbor to the left, above or above left that is closest to where the three point. */
const paeth = (left: number, up: number, corner: number): number => {
  const toLeft = Math.abs(up - corner)
  const toUp = Math.abs(left - corner)
  const toCorner = Math.abs(left + up - 2 * corner)
  if (toLeft <= toUp && toLeft <= toCorner) return left
  return toUp <= toCorner ? up : corner
}

/** A PNG's five ways to foresee a byte from its neighbors, by number. */
const predictions: ((left: number, up: number, corner: number) => number)[] = [
  () => 0,
  (left) => left,
  (_, up) => up,
  (left, up) => (left + up) >> 1,
  paeth,
]

/**
 * Writes a row as its differences from what each prediction says, and keeps the prediction whose
 * differences are smallest, as those compress best. Nothing is lost: readers add them up again.
 */
const filterRow = (
  row: Uint8ClampedArray,
  above: Uint8ClampedArray,
  size: number,
): Uint8Array<ArrayBuffer> => {
  let best = new Uint8Array(row.length + 1)
  let spare = new Uint8Array(row.length + 1)
  let least = Number.POSITIVE_INFINITY
  predictions.forEach((predict, kind) => {
    spare[0] = kind
    let sum = 0
    for (let at = 0; at < row.length && sum < least; at += 1) {
      const left = at < size ? 0 : (row[at - size] ?? 0)
      const corner = at < size ? 0 : (above[at - size] ?? 0)
      const difference = ((row[at] ?? 0) - predict(left, above[at] ?? 0, corner)) & 0xff
      spare[at + 1] = difference
      sum += difference < 128 ? difference : 256 - difference
    }
    if (sum >= least) return
    least = sum
    ;[best, spare] = [spare, best]
  })
  return best
}

/** Writes a picture as a PNG that looks the very same, with its transparency and color profile. */
export const encodePng = async (picture: Picture): Promise<{ output: Output; losses: Loss[] }> => {
  const { width, height } = picture
  // The one of a screen can say whose it is.
  const profile = picture.profile && plain(picture.profile)?.profile
  const opaque = isOpaque(picture)
  const size = opaque ? 3 : 4

  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  // Eight bits for each of three colors, or of three colors and alpha.
  header.set([8, opaque ? 2 : 6], 8)

  const parts: Uint8Array<ArrayBuffer>[] = [Uint8Array.from(signature), pngChunk("IHDR", header)]
  if (profile) parts.push(await profileChunk(profile))

  let next = 0
  let above: Uint8ClampedArray = new Uint8ClampedArray(width * size)
  const stream = compress((controller) => {
    const pixels = rowsOf(picture, next, strip)
    const rows = opaque ? withoutAlpha(pixels) : clearHidden(pixels)
    const count = rows.length / (width * size)
    const filtered = new Uint8Array(count * (width * size + 1))
    for (let index = 0; index < count; index += 1) {
      const row = rows.subarray(index * width * size, (index + 1) * width * size)
      filtered.set(filterRow(row, above, size), index * (width * size + 1))
      above = row
    }
    controller.enqueue(filtered)
    next += count
    if (next >= height) controller.close()
  })
  await collect(stream, (bytes) => parts.push(pngChunk("IDAT", bytes)))
  parts.push(pngChunk("IEND", new Uint8Array()))
  return {
    output: { blob: new Blob(parts, { type: "image/png" }) },
    losses: picture.profile && !profile ? ["colors"] : [],
  }
}
