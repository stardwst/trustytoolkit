import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { decode } from "./decode.ts"
import { MakeError } from "./failure.ts"
import { inspect, type Format, type Kind } from "./inspect.ts"
import { knownIn, type Known } from "./neighbors.ts"
import type { Size } from "./pixels.ts"

/** Why a file can't be used. */
export type Problem = "format" | "animated" | "damaged" | "blocked" | "unsupported"

/** What a file turned out to be. Its size is that of the picture as people see it, turned upright. */
export type Check = (Kind & Size) | Refused

/** `found` is what a file is instead, if it is another kind of picture. */
export type Refused = { problem: Problem; found?: Known }

const every: readonly Format[] = ["jpeg", "png", "webp"]

/** A picture that is ready to work on. */
export type Source = { bytes: Uint8Array<ArrayBuffer>; kind: Kind; bitmap: ImageBitmap }

/** Opens a picture in one of these formats. */
export const open = async (file: Blob, formats = every): Promise<Source | Refused> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const known = knownIn(bytes)
  if (!formats.some((format) => format === known)) return { problem: "format", found: known }
  const kind = inspect(bytes)
  if ("problem" in kind) return kind
  const problem = canvasProblem()
  if (problem !== undefined) return { problem }
  try {
    return { bytes, kind, bitmap: await decode(file, bytes, kind.format) }
  } catch {
    return { problem: "damaged" }
  }
}

/** Opens a file again, to work on what was checked before. Throws a `MakeError` otherwise. */
export const reopen = async (file: Blob): Promise<Source> => {
  const source = await open(file).catch(() => {
    throw new MakeError("unread")
  })
  if (!("problem" in source)) return source
  const { problem } = source
  if (problem === "blocked" || problem === "unsupported") throw new MakeError(problem)
  // It opened when it was checked, so failing to decode it now points at the device.
  throw new MakeError(problem === "damaged" ? "device" : "changed")
}

export const check = async (file: Blob, formats?: readonly Format[]): Promise<Check> => {
  const source = await open(file, formats)
  if ("problem" in source) return source
  const { width, height } = source.bitmap
  source.bitmap.close()
  return { ...source.kind, width, height }
}
