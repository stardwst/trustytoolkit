import type { Bytes } from "@trustytoolkit/image/clean/bytes"
import { cleanPhoto, look, type Format } from "@trustytoolkit/image/clean/photo"
import type { Kept } from "@trustytoolkit/image/clean/split"

import { describe, type Finding } from "./findings.ts"

export type Report = { format: Format; found: Finding[] }

/** Looks at what a photo says besides its picture, and changes nothing. */
export const inspect = async (bytes: Uint8Array): Promise<Report> => {
  const { format, removed } = await look(bytes)
  return { format, found: describe(removed) }
}

export type Cleaned = Report & { bytes: Bytes; kept: Kept }

/** The same picture, bit for bit, in a file that says nothing else. */
export const clean = async (bytes: Uint8Array): Promise<Cleaned> => {
  const { removed, ...rest } = await cleanPhoto(bytes)
  return { ...rest, found: describe(removed) }
}
