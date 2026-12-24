import { decode } from "./decode.ts"
import { formatJson, type Mistake } from "./format.ts"
import { placeOf, type Place } from "./place.ts"

export type Input = {
  source: string | File
  /** What goes in front of an entry for each level. Without one, all space between entries goes. */
  indent?: string
}

export type Result =
  | { type: "nothing" }
  | {
      type: "made"
      blob: Blob
      /** The beginning, for the page. */
      preview: string
      whole: boolean
      sizes: { before: number; after: number }
    }
  | { type: "broken"; mistake: Mistake; place: Place; offset: number }
  /** Not in an encoding that is safe to read. */
  | { type: "unreadable" }

/** More than this is slow in a text area, and nobody reads it there. */
const shown = 200_000

const beginningOf = (chunks: readonly string[]): string => {
  let text = ""
  for (const chunk of chunks) {
    text += chunk
    if (text.length > shown) break
  }
  if (text.length <= shown) return text
  const line = text.lastIndexOf("\n", shown)
  // Without lines, it ends anywhere but inside of a character.
  return line > 0 ? text.slice(0, line) : text.slice(0, shown).replace(/[\uD800-\uDBFF]$/, "")
}

const read = async (source: string | File): Promise<string | undefined> => {
  if (typeof source === "string") return source
  const bytes = new Uint8Array(await source.arrayBuffer())
  try {
    return decode(bytes)
  } catch (error) {
    if (error instanceof TypeError) return undefined
    throw error
  }
}

export const convert = async ({ source, indent }: Input): Promise<Result> => {
  const text = await read(source)
  if (text === undefined) return { type: "unreadable" }
  if (typeof source === "string" && text.trim() === "") return { type: "nothing" }

  const outcome = formatJson(text, indent)
  if ("fault" in outcome) {
    const { mistake, offset } = outcome.fault
    return { type: "broken", mistake, offset, place: placeOf(text, offset) }
  }
  const blob = new Blob(outcome.chunks, { type: "application/json" })
  const preview = beginningOf(outcome.chunks)
  return {
    type: "made",
    blob,
    preview,
    whole: outcome.chunks.reduce((sum, { length }) => sum + length, 0) === preview.length,
    sizes: {
      before: typeof source === "string" ? new Blob([source]).size : source.size,
      after: blob.size,
    },
  }
}
