import { MakeError, reasonOf } from "@trustytoolkit/image/failure"
import { isHeic } from "@trustytoolkit/image/heic"
import { open } from "@trustytoolkit/image/open"
import { serve } from "@trustytoolkit/utils/worker"

import type { Picture } from "./gif/animate.ts"
import type { Jobs, Look } from "./jobs.ts"
import { guess, make, type Read } from "./make.ts"
import { isClear, pictureOf, thumbnailOf } from "./read.ts"

/** Opens a picture again that was looked at before. */
const reopen = async (file: File): Promise<ImageBitmap> => {
  const source = await open(file, { exact: true }).catch(() => {
    throw new MakeError("unread")
  })
  if (!("problem" in source)) return source.bitmap
  const { problem } = source
  if (problem === "blocked" || problem === "unsupported") throw new MakeError(problem)
  // It could be decoded before, so failing now points at the device.
  throw new MakeError(problem === "damaged" ? "device" : "changed")
}

/** So many pixels are kept, which take 100 MB, as each picture is needed more than once. */
const room = 25_000_000
let kept = { look: "", pictures: new Map<string, Picture>() }

/** The list takes each file only once, by these three. */
const keyOf = ({ name, size, lastModified }: File) => `${lastModified} ${size} ${name}`

/** Different pictures hardly ever have the same number of bytes. */
const repeatedIn = (files: File[]) => (index: number) =>
  files[index]?.size === files[index - 1]?.size

/** Reads pictures the way they are in the GIF, and keeps the first of them. */
const reader = (files: File[], { size, fitting, background }: Look): Read => {
  const look = JSON.stringify([size, fitting, background])
  if (kept.look !== look) kept = { look, pictures: new Map() }
  const { pictures } = kept
  const keys = files.map(keyOf)
  // Those that are gone from the list make room.
  for (const key of pictures.keys()) if (!keys.includes(key)) pictures.delete(key)
  return async (index) => {
    const known = pictures.get(keys[index]!)
    if (known) return known
    const bitmap = await reopen(files[index]!)
    try {
      const picture = pictureOf(bitmap, { size, fitting, background })
      if ((pictures.size + 1) * picture.length <= room) pictures.set(keys[index]!, picture)
      return picture
    } finally {
      bitmap.close()
    }
  }
}

serve({
  look: async (file) => {
    const source = await open(file, { exact: true })
    if ("problem" in source) {
      const { problem } = source
      return { problem: problem === "format" && (await isHeic(file)) ? "heic" : problem }
    }
    const { bitmap, kind, adjusted } = source
    try {
      const { width, height } = bitmap
      const clear = kind.format !== "jpeg" && isClear(bitmap)
      return { width, height, thumbnail: await thumbnailOf(bitmap), clear, adjusted }
    } catch {
      // It could be decoded, so what is missing is memory.
      return { problem: "damaged" }
    } finally {
      bitmap.close()
    }
  },
  guess: async ({ files, ...look }, _, signal) => {
    try {
      const stack = { size: look.size, count: files.length, repeated: repeatedIn(files) }
      return await guess(stack, reader(files, look), signal)
    } catch (error) {
      return { failed: reasonOf(error) }
    }
  },
  make: async ({ files, ...order }, report, signal) => {
    try {
      const wanted = { ...order, repeated: repeatedIn(files) }
      return await make(wanted, reader(files, order), report, signal)
    } catch (error) {
      return { failed: reasonOf(error) }
    }
  },
} satisfies Jobs)
