import { widthOf } from "./picture.ts"
import type { Matrix } from "./qr/matrix.ts"

/**
 * The picture's rows, one bit for each pixel, 1 for white. Each square is the same number of whole
 * pixels, so that all edges are sharp. What is left over makes the margin a little wider.
 */
export const rowsOf = (matrix: Matrix, pixels: number): Uint8Array<ArrayBuffer> => {
  const { size, squares } = matrix
  const scale = Math.floor(pixels / widthOf(matrix))
  if (scale < 1) throw new Error("The picture is too small for the code.")
  const start = Math.floor((pixels - size * scale) / 2)
  // Each row begins with a byte for its filter, which is none.
  const stride = Math.ceil(pixels / 8) + 1
  const rows = new Uint8Array(stride * pixels).fill(0xff)
  for (let y = 0; y < pixels; y += 1) {
    rows[y * stride] = 0
    const row = Math.floor((y - start) / scale)
    if (row < 0 || row >= size) continue
    for (let x = start; x < start + size * scale; x += 1) {
      const dark = squares[row * size + Math.floor((x - start) / scale)]
      if (dark) rows[y * stride + 1 + (x >>> 3)]! &= ~(0x80 >>> (x & 7))
    }
  }
  return rows
}

const deflate = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const crc32 = (bytes: Uint8Array): number => {
  let rest = 0xffffffff
  for (const byte of bytes) {
    rest ^= byte
    for (let bit = 0; bit < 8; bit += 1) rest = (rest >>> 1) ^ ((rest & 1) * 0xedb88320)
  }
  return ~rest >>> 0
}

const chunk = (type: string, data: Uint8Array): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(new TextEncoder().encode(type), 4)
  bytes.set(data, 8)
  view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)))
  return bytes
}

/**
 * A black and white PNG. It is written here and not by a canvas, as some browsers answer with noise
 * when a page reads one, and as this file is many times smaller.
 */
export const toPng = async (matrix: Matrix, pixels: number): Promise<Blob> => {
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, pixels)
  view.setUint32(4, pixels)
  // One bit for each pixel. The zeros after it stand for shades of gray and the usual compression.
  header[8] = 1
  const signature = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  const data = await deflate(rowsOf(matrix, pixels))
  const parts = [signature, chunk("IHDR", header), chunk("IDAT", data)]
  return new Blob([...parts, chunk("IEND", new Uint8Array())], { type: "image/png" })
}
