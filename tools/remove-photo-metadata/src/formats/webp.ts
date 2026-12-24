import { webpChunks, type Chunk } from "@trustytoolkit/image/inspect"

import { find, isSame, join, latin, viewOf } from "../bytes.ts"
import { onlyTurned } from "../exif.ts"
import { plain } from "../profile.ts"
import { Refusal, type Piece, type Split } from "../split.ts"

/** The header's marks for what else the file has. */
const flags = { animation: 2, exif: 8, alpha: 16, profile: 32 }

const pixels = new Set(["VP8 ", "VP8L", "ALPH"])

const size = (value: number): Uint8Array => {
  const bytes = new Uint8Array(4)
  viewOf(bytes).setUint32(0, value, true)
  return bytes
}

const webpChunk = (name: string, data: Uint8Array): Uint8Array =>
  join(latin(name), size(data.length), data, new Uint8Array(data.length % 2))

const describe = ({ name, data }: Chunk): Piece => {
  if (name === "EXIF") return { kind: "exif", data }
  if (name === "XMP ") return { kind: "xmp", data }
  return { kind: name === "C2PA" ? "credentials" : "other" }
}

/** A picture of an animation: 16 bytes about its place and time, and then parts of its own. */
const frame = (data: Uint8Array): { chunk: Uint8Array; removed: Piece[] } => {
  // The parts are read as those of a file, whose own beginning takes 12 bytes.
  const file = join(latin("RIFF"), size(data.length - 16 + 4), latin("WEBP"), data.subarray(16))
  const chunks = [...webpChunks(file)]
  const [own, others] = [
    chunks.filter(({ name }) => pixels.has(name)),
    chunks.filter(({ name }) => !pixels.has(name)),
  ]
  return {
    chunk: webpChunk(
      "ANMF",
      join(data.subarray(0, 16), ...own.map((chunk) => webpChunk(chunk.name, chunk.data))),
    ),
    removed: others.map(describe),
  }
}

export const splitWebp = (bytes: Uint8Array): Split => {
  const chunks = [...webpChunks(bytes)]
  const header = chunks.find(({ name }) => name === "VP8X")
  if (!chunks.some(({ name }) => name === "ANMF" || name === "VP8 " || name === "VP8L")) {
    throw new Refusal("damaged")
  }
  if (header && header.data.length < 10) throw new Refusal("damaged")

  // Without a header, nothing goes by the profile and EXIF data.
  const exif = header && chunks.find(({ name }) => name === "EXIF")
  const turned = exif && onlyTurned(exif.data)
  const own = header && chunks.find(({ name }) => name === "ICCP")
  const colors = own && plain(own.data)

  const removed: Piece[] = []
  const parts = chunks.flatMap((chunk): Uint8Array[] => {
    const { name, data } = chunk
    if (chunk === header) {
      const about = new Uint8Array(data.subarray(0, 10))
      const stay = (data[0] ?? 0) & (flags.animation | flags.alpha)
      about.set([stay | (turned ? flags.exif : 0) | (colors ? flags.profile : 0), 0, 0, 0])
      return [webpChunk(name, about)]
    }
    if (chunk === own && colors) {
      if (colors.device !== undefined) removed.push({ kind: "profile", name: colors.device })
      return [webpChunk(name, colors.profile)]
    }
    if (name === "ANMF") {
      const { chunk: picture, removed: others } = frame(data)
      removed.push(...others)
      return [picture]
    }
    if (pixels.has(name) || (name === "ANIM" && data.length === 6)) return [webpChunk(name, data)]
    if (chunk === exif && turned) {
      if (!isSame(turned, data)) removed.push(describe(chunk))
      return [webpChunk(name, turned)]
    }
    removed.push(describe(chunk))
    return []
  })

  const rest = bytes.subarray(chunks.reduce((end, chunk) => Math.max(end, chunk.end), 0))
  if (rest.some((byte) => byte !== 0)) {
    removed.push({ kind: find(rest, "ftyp") === -1 ? "leftover" : "video" })
  }
  const body = join(latin("WEBP"), ...parts)
  return {
    parts: [latin("RIFF"), size(body.length), body],
    removed,
    kept: { turned: turned !== undefined, colors: colors !== undefined },
  }
}
