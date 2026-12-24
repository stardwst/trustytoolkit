import { isLacking } from "@trustytoolkit/utils/browser"

import { isWhole } from "../clean/formats/png.ts"
import { pngChunks, startsWith, type Chunk } from "../inspect.ts"
import { orientationIn, upright } from "../metadata.ts"
import {
  bitsOf,
  headerIn,
  isSound,
  roundsOf,
  rowSize,
  sizeOf,
  type Header,
  type Round,
} from "../png.ts"
import { mostPixels, rowsOf, strip, type Picture, type Taker } from "./picture.ts"
import { colorsForPixels } from "./pngColors.ts"
import { createPainter, unfilter } from "./pngRows.ts"
import { Refusal, type Loss } from "./protocol.ts"
import { turnUpright } from "./turn.ts"

type Bytes = Uint8Array<ArrayBuffer>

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
  /** Whether the data ends here, and properly. */
  const isOver = async (): Promise<boolean> => {
    if (piece.length > 0) return false
    try {
      const { done, value } = await reader.read()
      return done || (value.length === 0 && (await isOver()))
    } catch {
      return false
    }
  }
  const stop = () => void reader.cancel().catch(() => {})
  return { fill, more, stop, isOver }
}

/** How much is unpacked at a time. Safari would otherwise hand out the whole picture at once. */
const portion = 65_536

const portionsOf = function* (parts: Uint8Array[]): Generator<Bytes> {
  for (const part of parts) {
    for (let at = 0; at < part.length; at += portion) {
      yield part.subarray(at, at + portion) as Bytes
    }
  }
}

const inflate = (parts: Uint8Array[]): ReadableStream<Uint8Array> => {
  const portions = portionsOf(parts)
  const packed = new ReadableStream<Bytes>(
    {
      pull: (controller) => {
        const { done, value } = portions.next()
        if (done) controller.close()
        else controller.enqueue(value)
      },
    },
    { highWaterMark: 0 },
  )
  return packed.pipeThrough(new DecompressionStream("deflate"))
}

/** What programs and cameras note in a PNG, which nobody sees in the picture. */
const notes = new Set(["eXIf", "tEXt", "zTXt", "iTXt"])

/** The parts that nothing can be read without, which start with a capital letter. */
const vital = new Set(["IHDR", "PLTE", "IDAT", "IEND"])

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

/** Deflate can't make anything smaller than this share of it. */
const mostShrunk = 1032

const hasNotes = (chunks: Chunk[]): boolean => chunks.some(({ name }) => notes.has(name))

export type PngPicture = { picture: Picture; losses: Loss[] }

/** Whether it has more pixels than a device can be expected to work on. */
export const isTooBig = ({ width, height }: Header): boolean => width * height > mostPixels

/** Looks through a PNG's parts, and refuses what can't be a picture before any memory is taken. */
const opened = (bytes: Bytes, still: boolean) => {
  const chunks = chunksOf(bytes)
  const find = (name: string) => chunks.find((chunk) => chunk.name === name)?.data
  if (!still && find("acTL")) throw new Refusal("animated")
  const header = headerIn(find("IHDR") ?? new Uint8Array())
  if (header === undefined) throw new Refusal("damaged")
  if (isTooBig(header)) throw new Refusal("size")
  const stored = chunks
    .filter(({ name, data }) => name === "IDAT" && data.length > 0)
    .map(({ data }) => data)
  // Too little data for the size it states.
  if (sizeOf(header) > stored.reduce((sum, { length }) => sum + length, 0) * mostShrunk) {
    throw new Refusal("damaged")
  }
  return { chunks, find, header, stored }
}

type Opened = ReturnType<typeof opened>

/** Hands every row to `take` as it was before it was stored. `true` if nothing comes after them. */
const eachRow = async (
  { header, stored }: Opened,
  take: (row: Uint8Array, round: Round, y: number) => void,
  { restore = true, toEnd = false } = {},
): Promise<boolean> => {
  const { fill, more, stop, isOver } = createReader(inflate(stored))
  const size = Math.max(1, bitsOf(header) >> 3)
  try {
    for (const round of roundsOf(header)) {
      if (round.columns === 0) continue
      const length = rowSize(header, round.columns)
      let [line, last] = [new Uint8Array(length), new Uint8Array(length)]
      for (let y = 0; y < round.rows; y += 1) {
        const state = { at: 0 }
        // Only what isn't there yet is waited for, as there can be many thousand rows.
        // oxlint-disable-next-line no-await-in-loop
        while (!fill(line, state)) await more()
        const row = line.subarray(1)
        const kind = line[0] ?? 0
        if (kind > 4) throw new Refusal("damaged")
        if (restore) unfilter(kind, row, last.subarray(1), size)
        take(row, round, y)
        ;[line, last] = [last, line]
      }
    }
    return toEnd && (await isOver())
  } finally {
    // Whatever else the file would unpack to isn't wanted.
    stop()
  }
}

/**
 * Refuses a PNG that `decodePng` would refuse, without keeping its pixels. Says whether its data can
 * be handed on as it is, which it can't if anything comes after the last pixel.
 */
export const checkPng = async (bytes: Bytes): Promise<boolean> => {
  const png = opened(bytes, true)
  const { header, find } = png
  // Only a pixel that points into a list can be wrong by itself.
  const paint = header.type === 3 ? createPainter(header, find) : undefined
  const spare = new Uint8Array(paint ? header.width * 4 : 0)
  return eachRow(png, (row, { columns }) => paint?.(row, columns, spare, 0, 4), {
    restore: paint !== undefined,
    toEnd: true,
  })
}

/** Decodes a PNG of any kind to the pixels it holds, with 8 bits for each number, upright. */
export const decodePng = async (bytes: Bytes, { still = false } = {}): Promise<PngPicture> => {
  const png = opened(bytes, still)
  const { chunks, find, header } = png
  const { width, height, type } = header
  const { profile, tone, losses } = await colorsForPixels(find, type === 0 || type === 4)
  const paint = createPainter(header, find, tone)
  const pixels = new Uint8Array(width * height * 4)
  await eachRow(png, (row, { left, top, across, down, columns }, y) =>
    paint(row, columns, pixels, ((top + y * down) * width + left) * 4, across * 4),
  )

  if (hasNotes(chunks)) losses.push("details")
  const picture = { width, height, pixels, stride: width * 4, ...(profile && { profile }) }
  return { picture: turnUpright(picture, orientationIn(bytes, "png")), losses }
}

/**
 * Decodes a PNG for something that takes a picture from the top, a few rows at a time, so that the
 * whole of it isn't in memory twice. `start` comes before anything is unpacked, and can refuse the
 * size. An interlaced PNG, or one on its side, is only complete at the end, and handed on then.
 */
export const streamPng = async <Made extends Taker>(
  bytes: Bytes,
  start: (size: { width: number; height: number }) => Made,
): Promise<{ made: Made } & Pick<Picture, "profile"> & Pick<PngPicture, "losses">> => {
  const png = opened(bytes, false)
  const { chunks, find, header } = png
  const { width, height, type } = header
  const orientation = orientationIn(bytes, "png")
  const made = start(orientation > 4 ? { width: height, height: width } : { width, height })
  // The rows alone don't tell whether the sum behind them is right, and browsers mind it differently.
  // A browser that can't unpack anything gets as far as that, and the page then says so.
  if (!isLacking("DecompressionStream") && !(await isWhole(bytes))) throw new Refusal("damaged")

  if (header.interlaced || orientation !== upright) {
    const { picture, losses } = await decodePng(bytes)
    for (let top = 0; top < picture.height; top += strip) {
      made.add(rowsOf(picture, top, strip), top)
    }
    return { made, profile: picture.profile, losses }
  }

  const { profile, tone, losses } = await colorsForPixels(find, type === 0 || type === 4)
  const paint = createPainter(header, find, tone)
  const pixels = new Uint8Array(Math.min(strip, height) * width * 4)
  await eachRow(png, (row, _, y) => {
    const at = y % strip
    paint(row, width, pixels, at * width * 4, 4)
    if (at < strip - 1 && y < height - 1) return
    made.add(new Uint8ClampedArray(pixels.buffer, 0, (at + 1) * width * 4), y - at)
  })
  if (hasNotes(chunks)) losses.push("details")
  return { made, profile, losses }
}
