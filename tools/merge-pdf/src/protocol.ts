import type { Check } from "./pdf.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job = { type: "check"; file: File } | { type: "merge"; files: File[] }

export type Request = { id: number; job: Job }

export type Response = { id: number } & (
  | { type: "progress"; share: number }
  | { type: "checked"; check: Check }
  | { type: "merged"; blob: Blob }
  | { type: "failed" }
)
