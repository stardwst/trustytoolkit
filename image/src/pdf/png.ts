import { checkPng, decodePng } from "../converter/decodePng.ts"
import { flatten, rowsOf, strip, type Picture as Decoded } from "../converter/picture.ts"
import { colorsOf } from "../converter/pngColors.ts"
import { orientationOf, upright } from "../metadata.ts"
import { filterRows } from "./filter.ts"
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

/** Whether it was made for HDR screens. A PDF shows it as if it were for others. */
export const isHdr = async (bytes: Bytes): Promise<boolean> => {
  const chunks = chunksOf(bytes)
  const find = (name: string) => chunks.find(({ type }) => type === name)?.data
  return (await colorsOf(find, false)).losses.includes("hdr")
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

/** Our own rows for a PDF, a strip at a time, with what is see-through laid on white. */
const rowsFrom = async (picture: Decoded): Promise<{ data: Blob; clear: boolean }> => {
  const { width, height } = picture
  let next = 0
  let above: Bytes | undefined
  let clear = false
  const rows = new ReadableStream<Bytes>({
    pull: (controller) => {
      const pixels = rowsOf(picture, next, strip)
      clear = flatten(pixels) || clear
      const filtered = filterRows(pixels, width, above)
      above = filtered.last
      controller.enqueue(filtered.rows)
      next += strip
      if (next >= height) controller.close()
    },
  })
  const data = await new Response(rows.pipeThrough(new CompressionStream("deflate"))).blob()
  return { data, clear }
}

const profiled = (profile: Bytes | undefined) =>
  profile && { profile: { data: profile, deflated: false } }

/** Reads the pixels, for a PNG that a PDF can't hold as it is. */
const redrawn = async (bytes: Bytes): Promise<Picture> => {
  const { picture } = await decodePng(bytes, { still: true })
  const { width, height, profile } = picture
  return {
    width,
    height,
    orientation: upright,
    bits: 8,
    inverted: false,
    encoding: "rows",
    color: { space: "rgb", ...profiled(profile) },
    ...(await rowsFrom(picture)),
  }
}

/**
 * Takes a PNG's pixels as they are, still compressed, where a PDF can hold them. Transparency,
 * interlacing and a brightness curve of its own need them read and written anew. Either way the
 * colors are what `colorsOf` says, so that two PNGs that say the same look the same.
 */
export const readPng = async (bytes: Bytes): Promise<Picture | undefined> => {
  const chunks = chunksOf(bytes)
  const find = (type: string) => chunks.find((chunk) => chunk.type === type)?.data

  const header = find("IHDR")
  const pixels = chunks.filter(({ type }) => type === "IDAT")
  if (header === undefined || header.length < 13 || pixels.length === 0) return undefined
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
  const [bits = 0, type, , , interlaced] = header.subarray(8)
  const isGray = type === colorTypes.gray
  const isListed = type === colorTypes.palette
  const { profile, tone } = await colorsOf(find, isGray || type === 4)

  const isPlain =
    interlaced === 0 && find("tRNS") === undefined && (isGray || isListed || type === 2)
  if (!isPlain || (tone && !isListed) || (profile && isGray)) return redrawn(bytes)

  // Anything after the last pixel stays out of the PDF.
  if (!(await checkPng(bytes))) return redrawn(bytes)

  const exif = find("eXIf")
  const picture = {
    width: view.getUint32(0),
    height: view.getUint32(4),
    orientation: exif ? orientationOf(exif) : upright,
    bits,
    inverted: false,
    encoding: "rows",
    data: new Blob(pixels.map(({ data }) => data)),
  } as const
  if (!isListed)
    return { ...picture, color: { space: isGray ? "gray" : "rgb", ...profiled(profile) } }
  const palette = find("PLTE")
  const toned = tone ? palette?.map((value) => Math.round(tone(value / 255) * 255)) : palette
  return toned && { ...picture, color: { space: "palette", palette: toned, ...profiled(profile) } }
}
