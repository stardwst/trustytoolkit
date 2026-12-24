import { reasonOf } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { check } from "../open.ts"
import type { Made, Request, Response } from "./protocol.ts"

type Options = {
  /**
   * Loads all that any file may need, or tries again. Never fails. It starts with the worker, as
   * asking for something only when a file needs it would tell the server about the file.
   */
  loadAll: () => Promise<unknown>
  /** Those that the tool takes. */
  formats?: readonly Format[]
}

/** Runs in a tool's worker. `make` turns one file into the new one. */
export const serve = <Goal, Result extends Made>(
  make: (file: File, goal: Goal) => Promise<Result>,
  { loadAll, formats }: Options,
): void => {
  let loading = loadAll()

  const run = async ({ id, job }: Request<Goal>): Promise<Response<Result>> => {
    if (job.type === "check") return { id, type: "checked", check: await check(job.file, formats) }
    loading = loadAll()
    return { id, type: "made", result: await make(job.file, job.goal) }
  }

  // One job after another, so that only one picture at a time takes up memory.
  let last: Promise<void> = Promise.resolve()

  addEventListener("message", ({ data }: MessageEvent<Request<Goal>>) => {
    last = last
      .then(() => run(data))
      .catch(async (error: unknown): Promise<Response<Result>> => {
        // The page ends the worker then. If that cut off a request, the server would see that there
        // was something wrong with the file.
        await loading
        return { id: data.id, type: "failed", reason: reasonOf(error) }
      })
      .then((response) => postMessage(response))
  })
}
