import { reasonOf } from "../image/failure.ts"
import { check } from "../image/open.ts"
import type { Made, Request, Response } from "./protocol.ts"

/** Runs in a tool's worker. `make` turns one file into the new one. */
export const serve = <Goal, Result extends Made>(
  make: (file: File, goal: Goal) => Promise<Result>,
): void => {
  const run = async ({ id, job }: Request<Goal>): Promise<Response<Result>> =>
    job.type === "check"
      ? { id, type: "checked", check: await check(job.file) }
      : { id, type: "made", result: await make(job.file, job.goal) }

  // One job after another, so that only one picture at a time takes up memory.
  let last: Promise<void> = Promise.resolve()

  addEventListener("message", ({ data }: MessageEvent<Request<Goal>>) => {
    last = last
      .then(() => run(data))
      .catch((error: unknown): Response<Result> => ({
        id: data.id,
        type: "failed",
        reason: reasonOf(error),
      }))
      .then((response) => postMessage(response))
  })
}
