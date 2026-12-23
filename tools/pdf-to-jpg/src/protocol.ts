import type { Check, Picture } from "./pdf.ts"
import type { Quality } from "./resolution.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job = { type: "check"; file: File } | { type: "convert"; file: File; quality: Quality }

export type Request = { id: number; job: Job }

/** `zip` holds the images of all pages, if there are several. */
export type Result = { pictures: Picture[]; zip?: Blob }

export type Response = { id: number } & (
  | { type: "progress"; share: number }
  | { type: "checked"; check: Check }
  | { type: "converted"; result: Result }
  | { type: "failed" }
)
