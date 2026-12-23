import type { Check, Drawing } from "./pdf.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job = { type: "check"; file: File } | { type: "sign"; file: File; drawings: Drawing[] }

export type Request = { id: number; job: Job }

export type Response = { id: number } & (
  | { type: "checked"; check: Check }
  | { type: "signed"; blob: Blob }
  | { type: "failed" }
)

/** `ready` says that the worker's code has loaded, and is sent before anything else. */
export type Message = Response | { type: "ready" }
