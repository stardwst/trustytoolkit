import type { Check } from "../image/open.ts"
import type { Job, Made, Request, Response } from "./protocol.ts"

type Pending<Result> = { settle: (response: Response<Result>) => void; fail: () => void }

export type Client<Goal, Result> = {
  check: (file: File) => Promise<Check>
  make: (file: File, goal: Goal) => Promise<Result>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

/** Runs jobs in a tool's Web Worker, which `start` creates when the first one comes. */
export const createClient = <Goal, Result extends Made>(
  start: () => Worker,
): Client<Goal, Result> => {
  const pending = new Map<number, Pending<Result>>()
  let worker: Worker | undefined
  let count = 0

  const stop = () => {
    worker?.terminate()
    worker = undefined
    const jobs = [...pending.values()]
    pending.clear()
    jobs.forEach(({ fail }) => fail())
  }

  const launch = (): Worker => {
    const started = start()
    started.addEventListener("message", ({ data }: MessageEvent<Response<Result>>) =>
      pending.get(data.id)?.settle(data),
    )
    // The worker didn't load, or ran out of memory. The next job gets a new one.
    started.addEventListener("error", stop)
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
        fail: () => reject(new Error("The worker stopped.")),
      })
      worker ??= launch()
      worker.postMessage({ id, job } satisfies Request<Goal>)
    })

  return {
    check: async (file) => {
      const response = await run({ type: "check", file })
      if (response.type !== "checked") throw new Error("The file couldn't be checked.")
      return response.check
    },
    make: async (file, goal) => {
      const response = await run({ type: "make", file, goal })
      if (response.type !== "made") throw new Error("The image couldn't be made.")
      return response.result
    },
    stop,
  }
}
