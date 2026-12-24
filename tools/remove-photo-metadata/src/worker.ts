import type { Bytes } from "@trustytoolkit/image/clean/bytes"
import type { Format } from "@trustytoolkit/image/clean/photo"
import { Refusal, type Kept } from "@trustytoolkit/image/clean/split"
import { serve } from "@trustytoolkit/utils/worker"

import type { Finding } from "./findings.ts"
import { clean, inspect, type Report } from "./photo.ts"

/** Why a photo can't be used. `unread` is a file that is gone, and `device` one that is too big. */
export type Problem = Refusal["problem"] | "unread" | "device"

export type Result = {
  format: Format
  blob: Blob
  removed: Finding[]
  kept: Kept
}

const types: Record<Format, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
}

const attempt = async <Value>(
  file: File,
  use: (bytes: Bytes) => Promise<Value>,
): Promise<Value | { problem: Problem }> => {
  const buffer = await file.arrayBuffer().catch(() => undefined)
  if (buffer === undefined) return { problem: "unread" }
  try {
    return await use(new Uint8Array(buffer))
  } catch (error) {
    return { problem: error instanceof Refusal ? error.problem : "device" }
  }
}

const jobs = {
  look: (file: File): Promise<Report | { problem: Problem }> => attempt(file, inspect),
  clean: (file: File): Promise<Result | { problem: Problem }> =>
    attempt(file, async (bytes) => {
      const { bytes: result, found, format, kept } = await clean(bytes)
      const blob = new Blob([result], { type: types[format] })
      return { format, blob, removed: found, kept }
    }),
}

export type Jobs = typeof jobs

serve(jobs)
