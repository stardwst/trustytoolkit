import type { Check, Drawing } from "./pdf.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job = { type: "check"; file: File } | { type: "sign"; file: File; drawings: Drawing[] }

export type Request = { id: number; job: Job }

export type Response = { id: number } & (
  | { type: "checked"; check: Check }
  | { type: "signed"; blob: Blob }
  | { type: "failed" }
)
