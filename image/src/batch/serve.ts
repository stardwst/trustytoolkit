import { reasonOf } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { check } from "../open.ts"
import type { Made, Request, Response } from "./protocol.ts"

/** Runs in a tool's worker. `make` turns one file into the new one. `formats` are those it takes. */
export const serve = <Goal, Result extends Made>(
  make: (file: File, goal: Goal) => Promise<Result>,
  formats?: readonly Format[],
): void => {
  const run = async ({ id, job }: Request<Goal>): Promise<Response<Result>> =>
    job.type === "check"
      ? { id, type: "checked", check: await check(job.file, formats) }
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
