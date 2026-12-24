import { beginningOf } from "@trustytoolkit/utils/beginning"
import { breathe } from "@trustytoolkit/utils/worker"

import { decode } from "./decode.ts"
import { formatting, type Mistake, type Outcome } from "./format.ts"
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
      /** Whether the file or text began with a mark for its encoding, which is left out. */
      marked: boolean
      /** The first name that is in its object already. */
      repeated: Place | undefined
    }
  | { type: "broken"; mistake: Mistake; place: Place; offset: number }
  /** Valid, but the result would be too large. */
  | { type: "huge" }
  /** Not in an encoding that is safe to read. */
  | { type: "unreadable"; problem: "wide" | "other" }

const read = async (source: string | File): Promise<ReturnType<typeof decode>> =>
  typeof source === "string" ? { text: source } : decode(new Uint8Array(await source.arrayBuffer()))

/** Does the work in parts, and gives up between two of them when `signal` says so. */
const workOn = async (
  text: string,
  indent: string | undefined,
  signal: AbortSignal | undefined,
): Promise<Outcome> => {
  const work = formatting(text, indent)
  let step = work.next()
  while (step.done !== true) {
    // oxlint-disable-next-line no-await-in-loop -- The parts follow each other.
    await breathe()
    signal?.throwIfAborted()
    step = work.next()
  }
  return step.value
}

export const convert = async (
  { source, indent }: Input,
  _report?: unknown,
  signal?: AbortSignal,
): Promise<Result> => {
  const file = await read(source)
  if ("problem" in file) return { type: "unreadable", problem: file.problem }
  if (typeof source === "string" && file.text.trim() === "") return { type: "nothing" }

  // Editors on Windows put it there. Nobody can see it, so it isn't worth an error.
  const marked = file.text.startsWith("\uFEFF")
  const text = marked ? file.text.slice(1) : file.text
  const outcome = await workOn(text, indent, signal)
  if ("huge" in outcome) return { type: "huge" }
  if ("fault" in outcome) {
    const { mistake, offset } = outcome.fault
    const place = placeOf(text, offset)
    return { type: "broken", mistake, offset: marked ? offset + 1 : offset, place }
  }
  const { repeated } = outcome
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
    marked,
    repeated: repeated && placeOf(text, repeated.start, repeated.end - repeated.start),
  }
}
