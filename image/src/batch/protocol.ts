import type { Failure } from "../failure.ts"
import type { Format } from "../inspect.ts"
import type { Check } from "../open.ts"
import type { Size } from "../pixels.ts"

/** A finished image. A tool adds what else it has to say about it. */
export type Made = Size & {
  blob: Blob
  format: Format
  /** Whether the original could get brighter on an HDR screen than this one. */
  dimmed?: boolean
  /** Whether the picture had to be saved anew because the file is damaged. */
  renewed?: boolean
  /** Whether colors can still be under its see-through parts, as it is a WebP that stayed as it was. */
  veiled?: boolean
  /** Whether the original had more colors than this one can have. */
  reduced?: boolean
  /** Whether Firefox fitted its colors to the screen, and there was no way around that. */
  adjusted?: boolean
}

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job<Goal> = { type: "check"; file: File } | { type: "make"; file: File; goal: Goal }

export type Request<Goal> = { id: number; job: Job<Goal> }

export type Response<Result> = { id: number } & (
  | { type: "checked"; check: Check }
  | { type: "made"; result: Result }
  | { type: "failed"; reason: Failure }
)
