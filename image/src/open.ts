import { isLacking } from "@trustytoolkit/utils/browser"
import { canvasProblem } from "@trustytoolkit/utils/canvas"

import { isWhole } from "./clean/formats/png.ts"
import { decode } from "./decode.ts"
import { MakeError } from "./failure.ts"
import { inspect, type Format, type Kind } from "./inspect.ts"
import { knownIn } from "./neighbors.ts"
import type { Size } from "./pixels.ts"
import { careFor } from "./screen.ts"

/** Why a file can't be used. */
export type Problem = "format" | "animated" | "damaged" | "blocked" | "unsupported"

/** What a file turned out to be. Its size is that of the picture as people see it, turned upright. */
export type Check = (Kind & Size) | Refused

export type Refused = { problem: Problem }

const every: readonly Format[] = ["jpeg", "png", "webp"]

/** A picture that is ready to work on. */
export type Source = {
  bytes: Uint8Array<ArrayBuffer>
  kind: Kind
  bitmap: ImageBitmap
  /** It was opened to be `exact`, and still has colors that Firefox fitted to the screen. */
  adjusted: boolean
}

type Options = {
  /** The formats that the tool takes. */
  formats?: readonly Format[]
  /** For a tool that reads colors: it gets the picture's own, also where Firefox fits them to the screen. */
  exact?: boolean
}

export const open = async (
  file: Blob,
  { formats = every, exact = false }: Options = {},
): Promise<Source | Refused> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const known = knownIn(bytes)
  if (!formats.some((format) => format === known)) return { problem: "format" }
  const kind = inspect(bytes)
  if ("problem" in kind) return kind
  // Every PNG is packed, so without this there is no telling what is in it.
  if (kind.format === "png" && isLacking("DecompressionStream")) return { problem: "unsupported" }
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

export const check = async (file: Blob, formats?: readonly Format[]): Promise<Check> => {
  const source = await open(file, { formats })
  if ("problem" in source) return source
  const { width, height } = source.bitmap
  source.bitmap.close()
  return { ...source.kind, width, height }
}
