import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { isWhole } from "./clean/formats/png.ts"
import { decode } from "./decode.ts"
import { MakeError } from "./failure.ts"
import { inspect, type Kind } from "./inspect.ts"
import type { Size } from "./pixels.ts"
import { careFor } from "./screen.ts"

/** Why a file can't be used. */
export type Problem = "format" | "animated" | "damaged" | "blocked" | "unsupported"

/** What a file turned out to be. Its size is that of the picture as people see it, turned upright. */
export type Check = (Kind & Size) | { problem: Problem }

/** A picture that is ready to work on. */
export type Source = {
  bytes: Uint8Array<ArrayBuffer>
  kind: Kind
  bitmap: ImageBitmap
  /** It was opened to be `exact`, and still has colors that Firefox fitted to the screen. */
  adjusted: boolean
}

type Options = {
  /** For a tool that reads colors: it gets the picture's own, also where Firefox fits them to the screen. */
  exact?: boolean
}

export const open = async (
  file: Blob,
  { exact = false }: Options = {},
): Promise<Source | { problem: Problem }> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = inspect(bytes)
  if ("problem" in kind) return kind
  // Each browser makes something else of it, and what one shows would be saved for all of them.
  if (kind.format === "png" && !(await isWhole(bytes))) return { problem: "damaged" }
  const problem = canvasProblem(exact)
  if (problem !== undefined) return { problem }
  try {
    const care = exact ? await careFor(bytes, kind.format) : undefined
    const bitmap = await decode(file, bytes, kind.format, care?.options)
    return { bytes, kind, bitmap, adjusted: care?.adjusted ?? false }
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

export const check = async (file: Blob): Promise<Check> => {
  const source = await open(file)
  if ("problem" in source) return source
  const { width, height } = source.bitmap
  source.bitmap.close()
  return { ...source.kind, width, height }
}
