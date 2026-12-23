import type { Check } from "./convert.ts"
import type { Settings } from "./layout.ts"
import type { Job, Request, Response } from "./protocol.ts"

type Pending = { settle: (response: Response) => void; fail: () => void }

export type Client = {
  check: (file: File) => Promise<Check>
  convert: (files: File[], settings: Settings, report: (share: number) => void) => Promise<Blob>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

/** Runs jobs in a Web Worker, which starts with the first one. */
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

  const run = (job: Job, report: (share: number) => void = () => {}): Promise<Response> =>
    new Promise((resolve, reject) => {
      count += 1
      const id = count
      pending.set(id, {
        settle: (response) => {
          if (response.type === "progress") {
            report(response.share)
            return
          }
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
    convert: async (files, settings, report) => {
      const response = await run({ type: "convert", files, settings }, report)
      if (response.type !== "converted") throw new Error("The images couldn't be converted.")
      return response.blob
    },
    stop,
  }
}
