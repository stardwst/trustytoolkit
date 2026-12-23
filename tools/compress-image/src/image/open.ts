import { MakeError } from "./failure.ts"
import { inspect, type Kind } from "./inspect.ts"
import { webpOrientation } from "./metadata.ts"
import { canRead, turn, type Size } from "./pixels.ts"

/** Why a file can't be used. */
export type Problem = "format" | "animated" | "damaged" | "blocked"

/** What a file turned out to be. Its size is that of the picture as people see it, turned upright. */
export type Check = (Kind & Size) | { problem: Problem }

/** A picture that is ready to work on. */
export type Source = { bytes: Uint8Array<ArrayBuffer>; kind: Kind; bitmap: ImageBitmap }

const decode = async (
  file: Blob,
  bytes: Uint8Array<ArrayBuffer>,
  { format }: Kind,
): Promise<ImageBitmap> => {
  const bitmap = await createImageBitmap(file)
  return format === "webp" ? turn(bitmap, webpOrientation(bytes)) : bitmap
}

export const open = async (file: Blob): Promise<Source | { problem: Problem }> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = inspect(bytes)
  if ("problem" in kind) return kind
  if (!canRead()) return { problem: "blocked" }
  try {
    return { bytes, kind, bitmap: await decode(file, bytes, kind) }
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
  if (source.problem === "blocked") throw new MakeError("blocked")
  // It opened when it was checked, so failing to decode it now points at the device.
  throw new MakeError(source.problem === "damaged" ? "device" : "changed")
}

export const check = async (file: Blob): Promise<Check> => {
  const source = await open(file)
  if ("problem" in source) return source
  const { width, height } = source.bitmap
  source.bitmap.close()
  return { ...source.kind, width, height }
}
