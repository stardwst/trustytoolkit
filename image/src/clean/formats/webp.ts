import { webpChunks, type Chunk } from "@trustytoolkit/image/inspect"

import { webpChunk } from "../../chunk.ts"
import { find, isSame, join, latin, viewOf } from "../bytes.ts"
import { onlyLook } from "../exif.ts"
import { plain, spaceOf } from "../profile.ts"
import { gather, Refusal, type Piece, type Split } from "../split.ts"

/** The header's marks for what else the file has. */
const flags = { animation: 2, exif: 8, alpha: 16, profile: 32 }

const refuse = (): never => {
  throw new Refusal("damaged")
}

/** A number with its low byte first. */
const little = (value: number, size: number): Uint8Array =>
  Uint8Array.from({ length: size }, (_, index) => (value / 256 ** index) & 255)

const readLittle = (data: Uint8Array, start: number, size: number): number =>
  data.subarray(start, start + size).reduceRight((sum, byte) => sum * 256 + byte, 0)

const describe = ({ name, data }: Chunk): Piece => {
  if (name === "EXIF") return { kind: "exif", data }
  if (name === "XMP ") return { kind: "xmp", data }
  return { kind: name === "C2PA" ? "credentials" : "other" }
}

type Picture = {
  width: number
  height: number
  /** The compressed pixels, after how see-through they are, if that is kept apart. */
  chunks: Uint8Array[]
  used: Chunk[]
}

/** The size, which the compressed pixels start with. */
const sizeOf = ({ name, data }: Chunk): Pick<Picture, "width" | "height"> => {
  if (name === "VP8L") {
    if (data.length < 5 || data[0] !== 0x2f) return refuse()
    const bits = viewOf(data).getUint32(1, true)
    // The last bits say which version it is, of which there is only one.
    if (bits >>> 29 !== 0) return refuse()
    const [width, height] = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]
    return { width, height }
  }
  const isStart = data[3] === 0x9d && data[4] === 0x01 && data[5] === 0x2a
  if (data.length < 10 || !isStart) return refuse()
  const view = viewOf(data)
  const [width, height] = [view.getUint16(6, true), view.getUint16(8, true)]
  return { width: width & 0x3fff, height: height & 0x3fff }
}

const isPixels = ({ name }: Chunk): boolean => name === "VP8 " || name === "VP8L"

/** The first picture among these parts. A second one never shows. */
const pictureIn = (chunks: readonly Chunk[]): Picture => {
  const pixels = chunks.find(isPixels) ?? refuse()
  const before = chunks.slice(0, chunks.indexOf(pixels))
  const alpha = pixels.name === "VP8 " ? before.find(({ name }) => name === "ALPH") : undefined
  const size = sizeOf(pixels)
  if (size.width === 0 || size.height === 0) refuse()
  // The first byte says how it is packed, in all but two of its bits. If one of those is set, Chromium
  // shows the picture without anything see-through, and the others not at all.
  if ((alpha?.data[0] ?? 0) > 0x3f) throw new Refusal("damaged", { unclear: true })
  return {
    ...size,
    chunks: [
      ...(alpha ? [webpChunk("ALPH", alpha.data)] : []),
      webpChunk(pixels.name, pixels.data),
    ],
    used: alpha ? [alpha, pixels] : [pixels],
  }
}

/** Whether it says anywhere that a part of it is see-through. */
export const isVeiled = (bytes: Uint8Array): boolean =>
  gather(webpChunks(bytes)).some(({ name, data }) => {
    if (name === "VP8X") return ((data[0] ?? 0) & flags.alpha) !== 0
    // The bit behind the width and height.
    if (name === "VP8L") return ((data[4] ?? 0) & 0x10) !== 0
    return name === "ALPH"
  })

type Canvas = { width: number; height: number }

/** A picture of an animation: 16 bytes about its place and time, and then parts of its own. */
const frame = (data: Uint8Array, canvas: Canvas) => {
  if (data.length < 16) return refuse()
  // The parts are read as those of a file, whose own beginning takes 12 bytes.
  const inside = data.subarray(16)
  const file = join(latin("RIFF"), little(inside.length + 4, 4), latin("WEBP"), inside)
  const chunks = gather(webpChunks(file))
  const picture = pictureIn(chunks)
  const [left, top, width, height, time] = [0, 3, 6, 9, 12].map((at) => readLittle(data, at, 3))
  const { width: across, height: down } = picture
  const isRight = across === (width ?? 0) + 1 && down === (height ?? 0) + 1
  const fits = (left ?? 0) * 2 + across <= canvas.width && (top ?? 0) * 2 + down <= canvas.height
  if (!isRight || !fits) return refuse()
  const about = join(
    ...[left, top, width, height, time].map((value) => little(value ?? 0, 3)),
    Uint8Array.of((data[15] ?? 0) & 3),
  )
  const others = chunks.filter((chunk) => !picture.used.includes(chunk)).map(describe)
  const isReset = !isSame(about, data.subarray(0, 16))
  return {
    chunk: webpChunk("ANMF", join(about, ...picture.chunks)),
    removed: isReset ? [...others, { kind: "other" as const }] : others,
  }
}

/** What the file shows: one picture, or several that take turns. */
const readPixels = (chunks: readonly Chunk[], header: Chunk | undefined) => {
  const isMoving = header !== undefined && ((header.data[0] ?? 0) & flags.animation) !== 0
  if (!isMoving) {
    const picture = pictureIn(header ? chunks : chunks.filter(isPixels))
    return { ...picture, moving: false, removed: [] }
  }
  const start = chunks.find(({ name }) => name === "ANIM") ?? refuse()
  const [width, height] = [4, 7].map((at) => readLittle(header.data, at, 3) + 1)
  const canvas = { width: width ?? 0, height: height ?? 0 }
  const own = chunks.filter(({ name }) => name === "ANMF")
  if (own.length === 0 || start.data.length !== 6) return refuse()
  const frames = own.map(({ data }) => frame(data, canvas))
  // Browsers don't show the color that is noted for the background.
  const about = join(new Uint8Array(4), start.data.subarray(4))
  const isReset = !isSame(about, start.data)
  return {
    ...canvas,
    chunks: [webpChunk("ANIM", about), ...frames.map(({ chunk }) => chunk)],
    used: [start, ...own],
    moving: true,
    removed: [
      ...frames.flatMap(({ removed }) => removed),
      ...(isReset ? [{ kind: "other" as const }] : []),
    ],
  }
}

export const splitWebp = (bytes: Uint8Array): Split => {
  const chunks = gather(webpChunks(bytes))
  const header = chunks[0]?.name === "VP8X" ? chunks[0] : undefined
  if (header && header.data.length !== 10) return refuse()
  const picture = readPixels(chunks, header)
  const { width, height, moving } = picture
  // Browsers only show what is see-through if the header says that there is something.
  const alpha = header ? (header.data[0] ?? 0) & flags.alpha : 0
  if (header) {
    const isRight = [width, height].every(
      (value, index) => value === readLittle(header.data, 4 + index * 3, 3) + 1,
    )
    if (!isRight) return refuse()
  }

  // Without a header, nothing goes by the profile and EXIF data. The profile also has to be marked.
  const exif = header && chunks.find(({ name }) => name === "EXIF")
  const turned = exif && onlyLook(exif.data)
  const isMarked = ((header?.data[0] ?? 0) & flags.profile) !== 0
  const own = isMarked ? chunks.find(({ name }) => name === "ICCP") : undefined
  // Chromium passes over one behind the pixels, and Firefox doesn't, so it stays there.
  const pixelsAt = chunks.findIndex((chunk) => isPixels(chunk) || chunk.name === "ANMF")
  const isLate = own !== undefined && chunks.indexOf(own) > pixelsAt
  const colors = own && plain(own.data, spaceOf(own.data) === "RGB " ? "read" : "there")
  const about = join(
    Uint8Array.of(
      (moving ? flags.animation : 0) |
        (turned ? flags.exif : 0) |
        alpha |
        (colors ? flags.profile : 0),
      0,
      0,
      0,
    ),
    little(width - 1, 3),
    little(height - 1, 3),
  )

  const used = new Set([...picture.used, header])
  if (colors) used.add(own)
  if (exif && turned && isSame(turned, exif.data)) used.add(exif)
  const removed: Piece[] = [
    ...chunks.filter((chunk) => !used.has(chunk)).map(describe),
    ...picture.removed,
  ]
  if (colors?.device !== undefined) removed.push({ kind: "profile", name: colors.device })
  // The marks say what else there is, which has its own line. The bits next to them say nothing.
  const isOdd = header && ((header.data[0] ?? 0) & 0xc1) + readLittle(header.data, 1, 3) > 0
  if ((colors?.changed && colors.device === undefined) || isOdd) removed.push({ kind: "other" })

  const rest = bytes.subarray(chunks.reduce((end, chunk) => Math.max(end, chunk.end), 0))
  if (rest.some((byte) => byte !== 0)) {
    removed.push({ kind: find(rest, "ftyp") === -1 ? "leftover" : "video" })
  }
  const profile = colors ? [webpChunk("ICCP", colors.profile)] : []
  const body = join(
    latin("WEBP"),
    ...(header ? [webpChunk("VP8X", about)] : []),
    ...(isLate ? [] : profile),
    ...picture.chunks,
    ...(isLate ? profile : []),
    ...(turned ? [webpChunk("EXIF", turned)] : []),
  )
  return {
    parts: [latin("RIFF"), little(body.length, 4), body],
    removed,
    kept: {
      turned: turned !== undefined,
      colors: colors !== undefined,
      resolution: false,
      cropped: false,
      veiled: isVeiled(bytes),
    },
  }
}
