import { text } from "./bytes.ts"
import { isHeic, splitHeic } from "./formats/heic.ts"
import { splitJpeg } from "./formats/jpeg.ts"
import { splitPng } from "./formats/png.ts"
import { splitWebp } from "./formats/webp.ts"
import { rebuild, takeApart, type Rebuilt, type Splitter } from "./rebuild.ts"
import { Refusal, type Piece } from "./split.ts"

export type Format = "jpeg" | "png" | "webp" | "heic"

const formatOf = (bytes: Uint8Array): Format => {
  const start = text(bytes.subarray(0, 12))
  if (start.startsWith("\u00ff\u00d8\u00ff")) return "jpeg"
  if (start.startsWith(text(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)))) return "png"
  if (start.startsWith("RIFF") && start.endsWith("WEBP")) return "webp"
  if (isHeic(bytes)) return "heic"
  throw new Refusal("format")
}

const splitters: Record<Format, Splitter> = {
  jpeg: splitJpeg,
  png: splitPng,
  webp: splitWebp,
  heic: splitHeic,
}

/** Looks at what a photo of any format says besides its picture, and changes nothing. */
export const look = async (bytes: Uint8Array): Promise<{ format: Format; removed: Piece[] }> => {
  const format = formatOf(bytes)
  const { removed } = await takeApart(bytes, splitters[format])
  return { format, removed }
}

/** The same picture, bit for bit, in a file that says nothing else. */
export const cleanPhoto = async (bytes: Uint8Array): Promise<Rebuilt & { format: Format }> => {
  const format = formatOf(bytes)
  return { format, ...(await rebuild(bytes, splitters[format])) }
}
