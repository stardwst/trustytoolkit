import { orientationOf, upright } from "@trustytoolkit/image/metadata"

import { suits } from "./jpeg.ts"
import type { Bytes, Picture } from "./picture.ts"

type Chunk = { type: string; data: Bytes }

const chunksOf = (bytes: Bytes): Chunk[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: Chunk[] = []
  let at = 8
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    if (at + 12 + length > bytes.length || type === "IEND") return chunks
    chunks.push({ type, data: bytes.subarray(at + 8, at + 8 + length) })
    at += 12 + length
  }
  return chunks
}

/** The last part of every PNG, which is always the same. Other data may follow it. */
const ending = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]

/** Whether the image goes on to its end. Some browsers show a cut one anyway, with a part missing. */
export const isWholePng = (bytes: Bytes): boolean => {
  const last = chunksOf(bytes).at(-1)?.data
  if (last === undefined) return false
  // After the last part's checksum, and the length of the ending.
  const at = last.byteOffset - bytes.byteOffset + last.length + 8
  return ending.every((byte, index) => bytes[at + index] === byte)
}

const colorTypes = { gray: 0, rgb: 2, palette: 3 } as const

/** The profile, still deflated, as both formats store it. It comes after a name and a zero. */
const profileOf = async (chunk: Chunk | undefined, space: "gray" | "rgb") => {
  if (chunk === undefined) return undefined
  const data = chunk.data.subarray(chunk.data.indexOf(0) + 2)
  try {
    const inflated = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"))
    const profile = new Uint8Array(await new Response(inflated).arrayBuffer())
    return suits(profile, space) ? { data, deflated: true } : undefined
  } catch {
    return undefined
  }
}

/**
 * Takes a PNG's pixels as they are, still compressed. `undefined` for one that has transparency or
 * is interlaced, which a PDF would need in another form.
 */
export const readPng = async (bytes: Bytes): Promise<Picture | undefined> => {
  const chunks = chunksOf(bytes)
  const find = (type: string) => chunks.find((chunk) => chunk.type === type)

  const header = find("IHDR")?.data
  const exif = find("eXIf")?.data
  const pixels = chunks.filter(({ type }) => type === "IDAT")
  if (header === undefined || header.length < 13 || pixels.length === 0) return undefined
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
  const [bits = 0, type, , , interlaced] = header.subarray(8)
  if (interlaced !== 0 || find("tRNS") !== undefined) return undefined

  const picture = {
    width: view.getUint32(0),
    height: view.getUint32(4),
    orientation: exif ? orientationOf(exif) : upright,
    bits,
    inverted: false,
    encoding: "rows",
    data: new Blob(pixels.map(({ data }) => data)),
  } as const

  if (type === colorTypes.palette) {
    const palette = find("PLTE")?.data
    return palette && { ...picture, color: { space: "palette", palette } }
  }
  if (type !== colorTypes.gray && type !== colorTypes.rgb) return undefined
  const space = type === colorTypes.gray ? "gray" : "rgb"
  const profile = await profileOf(find("iCCP"), space)
  return { ...picture, color: { space, ...(profile && { profile }) } }
}
