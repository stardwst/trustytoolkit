import type { Check } from "./convert.ts"
import type { Settings } from "./layout.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job =
  | { type: "check"; file: File }
  | { type: "convert"; files: File[]; settings: Settings }

export type Request = { id: number; job: Job }

/** `ready` says that the worker's code has loaded, and is sent before anything else. */
export type Message = Response | { type: "ready" }

export type Response = { id: number } & (
  | { type: "progress"; share: number }
  | { type: "checked"; check: Check }
  | { type: "converted"; blob: Blob }
  | { type: "failed" }
)
