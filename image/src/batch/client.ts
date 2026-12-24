import { MakeError, type Failure } from "../failure.ts"
import type { Check } from "../open.ts"
import type { Job, Made, Request, Response } from "./protocol.ts"

type Pending<Result> = {
  settle: (response: Response<Result>) => void
  fail: (reason: Failure) => void
}

export type Client<Goal, Result> = {
  /**
   * Starts the worker, which loads all that any file may need. Call it for every file before anything
   * is known about it, as a missing request would tell the server that the file was refused.
   */
  open: () => void
  check: (file: File) => Promise<Check>
  make: (file: File, goal: Goal) => Promise<Result>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

/** Runs jobs in a tool's Web Worker, which `start` creates when it is needed. */
export const createClient = <Goal, Result extends Made>(
  start: () => Worker,
): Client<Goal, Result> => {
  const pending = new Map<number, Pending<Result>>()
  let worker: Worker | undefined
  let count = 0

  const end = (reason: Failure) => {
    worker?.terminate()
    worker = undefined
    const jobs = [...pending.values()]
    pending.clear()
    jobs.forEach(({ fail }) => fail(reason))
  }

  const stop = () => end("device")

  const launch = (): Worker => {
    const started = start()
    started.addEventListener("message", ({ data }: MessageEvent<Response<Result>>) =>
      pending.get(data.id)?.settle(data),
    )
    // The worker didn't load, or ran out of memory. The next job gets a new one. Only a script
    // that ran has more to say than that there was an error.
    started.addEventListener("error", (event) =>
      end(event instanceof ErrorEvent ? "device" : "load"),
    )
    return started
  }

  const run = (job: Job<Goal>): Promise<Response<Result>> =>
    new Promise((resolve, reject) => {
      count += 1
      const id = count
      pending.set(id, {
        settle: (response) => {
          pending.delete(id)
          // A codec that ran out of memory can't be used again, so the next job gets a new worker.
          if (response.type === "failed" && pending.size === 0) stop()
          resolve(response)
        },
        fail: (reason) => reject(new MakeError(reason)),
      })
      worker ??= launch()
      worker.postMessage({ id, job } satisfies Request<Goal>)
    })

  return {
    open: () => {
      worker ??= launch()
    },
    check: async (file) => {
      const response = await run({ type: "check", file })
      if (response.type !== "checked") throw new Error("The file couldn't be checked.")
      return response.check
    },
    make: async (file, goal) => {
      const response = await run({ type: "make", file, goal })
      if (response.type !== "made") {
        throw new MakeError(response.type === "failed" ? response.reason : "device")
      }
      return response.result
    },
    stop,
  }
}
