import type { Conversion, Entry, Job, Response } from "./protocol.ts"

type Task = {
  job: Job
  settle: (response: Response) => void
}

export type Client = {
  /** Converts a file once those before it are done. Never fails: a problem is a result too. */
  convert: (file: File, signal: AbortSignal) => Promise<Conversion>
  zip: (entries: Entry[], signal: AbortSignal) => Promise<Blob>
}

/**
 * Runs one job after another in a Web Worker, so that only one picture at a time takes up memory.
 * The worker starts, and loads its converter, with the first job. It ends when there is nothing
 * left to do, which is the only way to give back the memory that WebAssembly has taken.
 */
export const createClient = (start: () => Worker): Client => {
  const waiting: Task[] = []
  let current: Task | undefined
  let worker: Worker | undefined

  const end = () => {
    worker?.terminate()
    worker = undefined
  }

  const next = () => {
    current = waiting.shift()
    if (current === undefined) {
      end()
      return
    }
    worker ??= open()
    worker.postMessage(current.job)
  }

  const finish = (response: Response) => {
    // It may have run out of memory or be out of order. The next job gets a new one.
    if (response.type === "failed") end()
    current?.settle(response)
    next()
  }

  const open = (): Worker => {
    const opened = start()
    opened.addEventListener("message", ({ data }: MessageEvent<Response>) => finish(data))
    opened.addEventListener("error", () => finish({ type: "failed" }))
    return opened
  }

  const run = (job: Job, signal: AbortSignal): Promise<Response> =>
    new Promise((resolve, reject) => {
      const task: Task = { job, settle: resolve }
      signal.addEventListener("abort", () => {
        reject(signal.reason)
        const index = waiting.indexOf(task)
        if (index !== -1) waiting.splice(index, 1)
        if (current !== task) return
        end()
        next()
      })
      waiting.push(task)
      if (current === undefined) next()
    })

  return {
    convert: async (file, signal) => {
      const response = await run({ type: "convert", file }, signal)
      return response.type === "converted" ? response.conversion : { problem: "failed" }
    },
    zip: async (entries, signal) => {
      const response = await run({ type: "zip", entries }, signal)
      if (response.type !== "zipped") throw new Error("The files couldn't be packed.")
      return response.blob
    },
  }
}
