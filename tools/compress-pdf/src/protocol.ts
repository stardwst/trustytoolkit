import type { Strength } from "./compress.ts"
import type { Check, Problem } from "./document.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job =
  | { type: "check"; file: File }
  | { type: "compress"; file: File; strength: Strength }

export type Request = { id: number; job: Job }

export type Answer =
  | { type: "checked"; check: Check }
  | { type: "compressed"; blob: Blob }
  /** The result wouldn't be clearly smaller, so there is none. */
  | { type: "same" }
  /** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
  | { type: "refused"; problem: Problem | "unread" }
  | { type: "failed" }

export type Response =
  /** The code that works on PDFs has arrived. */
  { type: "ready" } | { id: number; type: "progress"; share: number } | ({ id: number } & Answer)
