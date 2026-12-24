import { checksum } from "../chunk.ts"
import { pngChunks, startsWith, type Chunk } from "../inspect.ts"
import { orientationIn } from "../metadata.ts"
import type { Picture } from "./picture.ts"
import { colorsOf } from "./pngColors.ts"
import { channelsOf, createPainter, unfilter, type Header } from "./pngRows.ts"
import { Refusal, type Loss } from "./protocol.ts"
import { turnUpright } from "./turn.ts"

type Bytes = Uint8Array<ArrayBuffer>

const bitsOf: Record<number, number[]> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
}

const headerOf = (data: Uint8Array | undefined): Header => {
  if (data?.length !== 13) throw new Refusal("damaged")
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const [width, height] = [view.getUint32(0), view.getUint32(4)]
  const [bits = 0, type = 0, compression = 0, filter = 0, interlace = 0] = data.subarray(8)
  const isKnown =
    bitsOf[type]?.includes(bits) && compression === 0 && filter === 0 && interlace <= 1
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
  const stop = () => void reader.cancel().catch(() => {})
  return { fill, more, stop }
}

/** Which pixels each round of an interlaced PNG brings: where they start, and how far apart. */
const rounds: Round[] = [
  { left: 0, top: 0, across: 8, down: 8 },
  { left: 4, top: 0, across: 8, down: 8 },
  { left: 0, top: 4, across: 4, down: 8 },
  { left: 2, top: 0, across: 4, down: 4 },
  { left: 0, top: 2, across: 2, down: 4 },
  { left: 1, top: 0, across: 2, down: 2 },
  { left: 0, top: 1, across: 1, down: 2 },
]

const inflate = (parts: Uint8Array[]): ReadableStream<Uint8Array> =>
  new Blob(parts as Bytes[]).stream().pipeThrough(new DecompressionStream("deflate"))

/** What programs and cameras note in a PNG, which nobody sees in the picture. */
const notes = new Set(["eXIf", "tEXt", "zTXt", "iTXt"])

/** The parts that nothing can be read without, which start with a capital letter. */
const vital = new Set(["IHDR", "PLTE", "IDAT", "IEND"])

/** Whether a part is as it was written, which the checksum behind it tells. */
const isSound = (bytes: Bytes, { start, end }: Chunk): boolean =>
  checksum(bytes.subarray(start + 4, end - 4)) ===
  new DataView(bytes.buffer, bytes.byteOffset + end - 4, 4).getUint32(0)

const partsOf = (bytes: Bytes): Chunk[] => {
  try {
    return [...pngChunks(bytes)]
  } catch {
    throw new Refusal("damaged")
  }
}

const chunksOf = (bytes: Bytes): Chunk[] => {
  if (!startsWith(bytes, "\u0089PNG\r\n\u001a\n")) throw new Refusal("format")
  const chunks = partsOf(bytes)
  // Also of parts that nobody needs to know, as it may be the name that is damaged.
  const isWrong = (chunk: Chunk) =>
    !isSound(bytes, chunk) || (/^[A-Z]/.test(chunk.name) && !vital.has(chunk.name))
  if (chunks[0]?.name !== "IHDR" || chunks.some(isWrong)) throw new Refusal("damaged")
  return chunks
}

/** More takes 400 MB and as much again for the JPG, which few phones have to give. */
const mostPixels = 100_000_000

/** Deflate can't make anything smaller than this share of it. */
const mostShrunk = 1032

type Round = { left: number; top: number; across: number; down: number }

/** How many pixels a round has, in rows of so many. The byte in front says how a row is stored. */
const roundOf = ({ width, height }: Header, depth: number, { left, top, across, down }: Round) => {
  const columns = Math.max(0, Math.ceil((width - left) / across))
  const rows = columns === 0 ? 0 : Math.max(0, Math.ceil((height - top) / down))
  return { left, top, across, down, columns, rows, length: 1 + Math.ceil((columns * depth) / 8) }
}

export type PngPicture = { picture: Picture; losses: Loss[] }

/** Decodes a PNG of any kind to the pixels it holds, with 8 bits for each number, upright. */
export const decodePng = async (bytes: Bytes): Promise<PngPicture> => {
  const chunks = chunksOf(bytes)
  const find = (name: string) => chunks.find((chunk) => chunk.name === name)?.data
  if (find("acTL")) throw new Refusal("animated")
  const header = headerOf(find("IHDR"))
  const { width, height, bits, type, interlaced } = header
  if (width * height > mostPixels) throw new Refusal("size")

  const depth = bits * (channelsOf[type] ?? 1)
  const plan = (interlaced ? rounds : [{ left: 0, top: 0, across: 1, down: 1 }]).map((round) =>
    roundOf(header, depth, round),
  )
  const stored = chunks.filter(({ name }) => name === "IDAT").map(({ data }) => data)
  const needed = plan.reduce((sum, { rows, length }) => sum + rows * length, 0)
  // Too little data for the size it states. Known before any memory is taken for the pixels.
  if (needed > stored.reduce((sum, { length }) => sum + length, 0) * mostShrunk) {
    throw new Refusal("damaged")
  }

  const paint = createPainter(header, find)
  const { profile, losses } = await colorsOf(find, type === 0 || type === 4)
  const pixels = new Uint8Array(width * height * 4)
  const size = Math.max(1, depth >> 3)
  const { fill, more, stop } = createReader(inflate(stored))

  try {
    for (const { left, top, across, down, columns, rows, length } of plan) {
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
  } finally {
    // Whatever else the file would unpack to isn't wanted.
    stop()
  }

  if (chunks.some(({ name }) => notes.has(name))) losses.push("details")
  const picture = { width, height, pixels, stride: width * 4, ...(profile && { profile }) }
  return { picture: turnUpright(picture, orientationIn(bytes, "png")), losses }
}
