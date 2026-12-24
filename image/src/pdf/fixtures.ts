import { pngChunk } from "../chunk.ts"
import type { Bytes } from "./picture.ts"

export const deflate = async (bytes: Iterable<number>): Promise<Bytes> => {
  const stream = new Blob([Uint8Array.from(bytes)]).stream()
  return new Uint8Array(
    await new Response(stream.pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
  )
}

/** Numbers as a PNG stores them, in four bytes each. */
export const long = (...values: number[]): number[] =>
  values.flatMap((value) => [value >>> 24, (value >> 16) & 255, (value >> 8) & 255, value & 255])

export type Part = [name: string, content: Iterable<number>]

export type Header = {
  width: number
  height: number
  type: number
  bits: number
  interlaced: number
}

/** A PNG with these parts in front of its pixels, which are deflated already. */
export const png = (
  { width = 2, height = 1, type = 2, bits = 8, interlaced = 0 }: Partial<Header>,
  parts: Part[],
  ...pixels: Iterable<number>[]
): Bytes => {
  const header = [...long(width, height), bits, type, 0, 0, interlaced]
  const whole: Part[] = [
    ["IHDR", header],
    ...parts,
    ...pixels.map((data): Part => ["IDAT", data]),
    ["IEND", []],
  ]
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  return Uint8Array.from(
    signature.concat(
      whole.flatMap(([name, content]) => Array.from(pngChunk(name, Uint8Array.from(content)))),
    ),
  )
}
