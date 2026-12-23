import type { Failure } from "../image/failure.ts"
import type { Format } from "../image/inspect.ts"
import type { Check } from "../image/open.ts"
import type { Size } from "../image/pixels.ts"

/** A finished image. A tool adds what else it has to say about it. */
export type Made = Size & { blob: Blob; format: Format }

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job<Goal> = { type: "check"; file: File } | { type: "make"; file: File; goal: Goal }

export type Request<Goal> = { id: number; job: Job<Goal> }

export type Response<Result> = { id: number } & (
  | { type: "checked"; check: Check }
  | { type: "made"; result: Result }
  | { type: "failed"; reason: Failure }
)
