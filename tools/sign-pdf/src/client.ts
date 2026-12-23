import type { Check, Drawing } from "./pdf.ts"
import type { Job, Request, Response } from "./protocol.ts"

type Pending = { settle: (response: Response) => void; fail: () => void }

export type Client = {
  check: (file: File) => Promise<Check>
  sign: (file: File, drawings: Drawing[]) => Promise<Blob>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

/** Runs jobs in a Web Worker, which starts, and loads the PDF library, with the first one. */
export const createClient = (): Client => {
  const pending = new Map<number, Pending>()
  let worker: Worker | undefined
  let count = 0

  const stop = () => {
    worker?.terminate()
    worker = undefined
    const jobs = [...pending.values()]
    pending.clear()
    jobs.forEach(({ fail }) => fail())
  }

  const start = (): Worker => {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    started.addEventListener("message", ({ data }: MessageEvent<Response>) =>
      pending.get(data.id)?.settle(data),
    )
    // The worker didn't load, or ran out of memory. The next job gets a new one.
    started.addEventListener("error", stop)
    return started
  }

  const run = (job: Job): Promise<Response> =>
    new Promise((resolve, reject) => {
      count += 1
      const id = count
      pending.set(id, {
        settle: (response) => {
          pending.delete(id)
          resolve(response)
        },
        fail: () => reject(new Error("The worker stopped.")),
      })
      worker ??= start()
      worker.postMessage({ id, job } satisfies Request)
    })

  return {
    check: async (file) => {
      const response = await run({ type: "check", file })
      if (response.type !== "checked") throw new Error("The file couldn't be checked.")
      return response.check
    },
    sign: async (file, drawings) => {
      const response = await run({ type: "sign", file, drawings })
      if (response.type !== "signed") throw new Error("The file couldn't be signed.")
      return response.blob
    },
    stop,
  }
}
