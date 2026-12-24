import { pngChunks, startsWith, type Chunk } from "../inspect.ts"
import { orientationIn } from "../metadata.ts"
import { rgbOnly, type Picture } from "./picture.ts"
import { Refusal, type Loss } from "./protocol.ts"
import { turnUpright } from "./turn.ts"

type Bytes = Uint8Array<ArrayBuffer>

type Header = { width: number; height: number; bits: number; type: number; interlaced: boolean }

/** Numbers for each pixel, by the color type: gray, colors, a place in a list, and with opacity. */
const channelsOf: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
const bitsOf: Record<number, number[]> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
}
const palette = 3

const headerOf = (data: Uint8Array | undefined): Header => {
  if (data?.length !== 13) throw new Refusal("damaged")
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const [width, height] = [view.getUint32(0), view.getUint32(4)]
  const [bits = 0, type = 0, , , interlace = 0] = data.subarray(8)
  const isKnown = bitsOf[type]?.includes(bits) && interlace <= 1
  if (!isKnown || width === 0 || height === 0) throw new Refusal("damaged")
  return { width, height, bits, type, interlaced: interlace === 1 }
}

/** Hands out the bytes of a stream by the row, so that they aren't all in memory at once. */
const createReader = (stream: ReadableStream<Uint8Array>) => {
  const reader = stream.getReader()
  let piece: Uint8Array = new Uint8Array()
  /** Fills `target`. `false` if there is more to come first. */
  const fill = (target: Uint8Array, state: { at: number }): boolean => {
    const part = piece.subarray(0, target.length - state.at)
    target.set(part, state.at)
    piece = piece.subarray(part.length)
    state.at += part.length
    return state.at === target.length
  }
  const more = async (): Promise<void> => {
    const { done, value } = await reader.read().catch(() => {
      throw new Refusal("damaged")
    })
    if (done) throw new Refusal("damaged")
    piece = value
  }
  return { fill, more }
}

/** Adds the neighbors that a row was stored without. `size` is how far away the one before is. */
const unfilter = (kind: number, row: Uint8Array, above: Uint8Array, size: number): void => {
  const { length } = row
  if (kind === 0) return
  if (kind === 1) {
    for (let at = size; at < length; at += 1) row[at] = (row[at] ?? 0) + (row[at - size] ?? 0)
    return
  }
  if (kind === 2) {
    for (let at = 0; at < length; at += 1) row[at] = (row[at] ?? 0) + (above[at] ?? 0)
    return
  }
  if (kind > 4) throw new Refusal("damaged")
  for (let at = 0; at < length; at += 1) {
    const left = at < size ? 0 : (row[at - size] ?? 0)
    const up = above[at] ?? 0
    if (kind === 3) {
      row[at] = (row[at] ?? 0) + ((left + up) >> 1)
      continue
    }
    const corner = at < size ? 0 : (above[at - size] ?? 0)
    const toLeft = Math.abs(up - corner)
    const toUp = Math.abs(left - corner)
    const toCorner = Math.abs(left + up - 2 * corner)
    const nearest = toUp <= toCorner ? up : corner
    row[at] = (row[at] ?? 0) + (toLeft <= toUp && toLeft <= toCorner ? left : nearest)
  }
}

/** Which pixels each round of an interlaced PNG brings: where they start, and how far apart. */
const rounds = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

const paintGray = (value: number, opacity: number, pixels: Uint8Array, to: number) => {
  pixels[to] = value
  pixels[to + 1] = value
  pixels[to + 2] = value
  pixels[to + 3] = opacity
}

/** Turns the numbers of a row into pixels of red, green, blue and opacity. */
const createPainter = ({ bits, type }: Header, find: (name: string) => Uint8Array | undefined) => {
  const channels = channelsOf[type] ?? 1
  const colors = find("PLTE") ?? new Uint8Array()
  const clear = find("tRNS")
  if (type === palette && colors.length < 3) throw new Refusal("damaged")
  // Of 16 bits only the upper 8 matter, as the results have no more.
  const step = bits === 16 ? 2 : 1
  const most = 2 ** Math.min(bits, 8) - 1

  /** The one color that is see-through, where a picture has no opacity for each pixel. */
  const hole =
    clear && (type === 0 || type === 2)
      ? clear.filter((_, at) => at < channels * 2 && (bits === 16 || at % 2 === 1))
      : undefined
  const opacityAt = (row: Uint8Array, at: number): number => {
    if (hole === undefined) return 255
    for (let index = 0; index < hole.length; index += 1) {
      if (row[at + index] !== hole[index]) return 255
    }
    return 0
  }

  const paintListed = (value: number, pixels: Uint8Array, to: number) => {
    pixels[to] = colors[value * 3] ?? 0
    pixels[to + 1] = colors[value * 3 + 1] ?? 0
    pixels[to + 2] = colors[value * 3 + 2] ?? 0
    pixels[to + 3] = clear?.[value] ?? 255
  }

  return (row: Uint8Array, count: number, pixels: Uint8Array, start: number, apart: number) => {
    let to = start
    for (let index = 0; index < count; index += 1, to += apart) {
      if (bits < 8) {
        const value = ((row[(index * bits) >> 3] ?? 0) >> (8 - bits - ((index * bits) & 7))) & most
        if (type === palette) paintListed(value, pixels, to)
        else paintGray((value * 255) / most, value === hole?.[0] ? 0 : 255, pixels, to)
        continue
      }
      const at = index * channels * step
      if (type === palette) paintListed(row[at] ?? 0, pixels, to)
      else if (channels <= 2) {
        const opacity = channels === 2 ? (row[at + step] ?? 0) : opacityAt(row, at)
        paintGray(row[at] ?? 0, opacity, pixels, to)
      } else {
        pixels[to] = row[at] ?? 0
        pixels[to + 1] = row[at + step] ?? 0
        pixels[to + 2] = row[at + 2 * step] ?? 0
        pixels[to + 3] = channels === 4 ? (row[at + 3 * step] ?? 0) : opacityAt(row, at)
      }
    }
  }
}

const inflate = (parts: Uint8Array[]): ReadableStream<Uint8Array> =>
  new Blob(parts as Bytes[]).stream().pipeThrough(new DecompressionStream("deflate"))

/** The color profile. It comes after a name, a zero, and another for how it is compressed. */
const profileOf = async (data: Uint8Array): Promise<Bytes | undefined> => {
  try {
    const whole = inflate([data.subarray(data.indexOf(0) + 2)])
    return new Uint8Array(await new Response(whole).arrayBuffer())
  } catch {
    // Browsers show a picture with a broken profile too.
    return undefined
  }
}

/** What programs and cameras note in a PNG, which nobody sees in the picture. */
const notes = new Set(["eXIf", "tEXt", "zTXt", "iTXt"])

const chunksOf = (bytes: Bytes): Chunk[] => {
  if (!startsWith(bytes, "\u0089PNG\r\n\u001a\n")) throw new Refusal("format")
  try {
    return [...pngChunks(bytes)]
  } catch {
    throw new Refusal("damaged")
  }
}

export type PngPicture = { picture: Picture; losses: Loss[] }

/** Decodes a PNG of any kind to the pixels it holds, with 8 bits for each number, upright. */
export const decodePng = async (bytes: Bytes): Promise<PngPicture> => {
  const chunks = chunksOf(bytes)
  const find = (name: string) => chunks.find((chunk) => chunk.name === name)?.data
  if (find("acTL")) throw new Refusal("animated")
  const header = headerOf(find("IHDR"))
  const { width, height, bits, type, interlaced } = header

  const paint = createPainter(header, find)
  const pixels = new Uint8Array(width * height * 4)
  const depth = bits * (channelsOf[type] ?? 1)
  const size = Math.max(1, depth >> 3)
  const { fill, more } = createReader(
    inflate(chunks.filter(({ name }) => name === "IDAT").map(({ data }) => data)),
  )

  for (const [left, top, across, down] of interlaced ? rounds : ([[0, 0, 1, 1]] as const)) {
    const columns = Math.ceil((width - left) / across)
    const rows = Math.ceil((height - top) / down)
    // A small picture has no pixels for some rounds, and nothing is stored for them.
    if (columns <= 0 || rows <= 0) continue
    // A byte in front says how the row is stored.
    const length = 1 + Math.ceil((columns * depth) / 8)
    let [line, last] = [new Uint8Array(length), new Uint8Array(length)]
    for (let y = 0; y < rows; y += 1) {
      const state = { at: 0 }
      // Only what isn't there yet is waited for, as there can be many thousand rows.
      // oxlint-disable-next-line no-await-in-loop
      while (!fill(line, state)) await more()
      const row = line.subarray(1)
      unfilter(line[0] ?? 0, row, last.subarray(1), size)
      paint(row, columns, pixels, ((top + y * down) * width + left) * 4, across * 4)
      ;[line, last] = [last, line]
    }
  }

  const color = find("iCCP")
  const stated = color && (await profileOf(color))
  const profile = stated && rgbOnly(stated)
  const losses: Loss[] = []
  if (chunks.some(({ name }) => notes.has(name))) losses.push("details")
  if (stated && !profile) losses.push("colors")
  const picture = { width, height, pixels, stride: width * 4, ...(profile && { profile }) }
  return { picture: turnUpright(picture, orientationIn(bytes, "png")), losses }
}
