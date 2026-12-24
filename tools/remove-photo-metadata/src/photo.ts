import type { Bytes } from "./bytes.ts"
import { join, text } from "./bytes.ts"
import { describe, type Finding } from "./findings.ts"
import { isHeic, splitHeic } from "./formats/heic.ts"
import { splitJpeg } from "./formats/jpeg.ts"
import { splitPng } from "./formats/png.ts"
import { splitWebp } from "./formats/webp.ts"
import { Refusal, type Kept, type Split } from "./split.ts"

export type Format = "jpeg" | "png" | "webp" | "heic"

const formatOf = (bytes: Uint8Array): Format | undefined => {
  const start = text(bytes.subarray(0, 12))
  if (start.startsWith("\u00ff\u00d8\u00ff")) return "jpeg"
  if (start.startsWith(text(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)))) return "png"
  if (start.startsWith("RIFF") && start.endsWith("WEBP")) return "webp"
  return isHeic(bytes) ? "heic" : undefined
}

const splitters: Record<Format, (bytes: Uint8Array) => Split | Promise<Split>> = {
  jpeg: splitJpeg,
  png: splitPng,
  webp: splitWebp,
  heic: splitHeic,
}

const split = async (bytes: Uint8Array): Promise<Split & { format: Format }> => {
  const format = formatOf(bytes)
  if (format === undefined) throw new Refusal("format")
  try {
    return { ...(await splitters[format](bytes)), format }
  } catch (error) {
    // Damaged files point to places that don't exist.
    throw error instanceof RangeError ? new Refusal("damaged") : error
  }
}

export type Report = { format: Format; found: Finding[] }

/** Looks at what a photo says besides its picture, and changes nothing. */
export const inspect = async (bytes: Uint8Array): Promise<Report> => {
  const { format, removed } = await split(bytes)
  return { format, found: describe(removed) }
}

export type Cleaned = Report & { bytes: Bytes; kept: Kept }

/** The same picture, bit for bit, in a file that says nothing else. */
export const clean = async (bytes: Uint8Array): Promise<Cleaned> => {
  const { format, parts, removed, kept } = await split(bytes)
  const result = join(...parts)
  // The page says that it is all gone, so the new file is read again before it is handed over.
  const { removed: left } = await split(result)
  if (left.length > 0) throw new Error("Something is left in the photo.")
  return { format, found: describe(removed), bytes: result, kept }
}
