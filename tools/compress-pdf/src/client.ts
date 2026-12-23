import type { Strength } from "./compress.ts"
import type { Answer, Job, Request, Response } from "./protocol.ts"

/** `unloaded` says that the worker never started, as its code couldn't be downloaded. */
export type Result = Answer | { type: "unloaded" }

type Pending = {
  job: Job
  settle: (result: Result) => void
  report: (share: number) => void
}

export type Client = {
  check: (file: File) => Promise<Result>
  compress: (file: File, strength: Strength, report: (share: number) => void) => Promise<Result>
  /** Ends whatever is still going on. Its promises never settle. */
  stop: () => void
}

/** Runs jobs in a Web Worker, which starts, and downloads the PDF engine, with the first one. */
export const createClient = (onReady: () => void): Client => {
  const pending = new Map<number, Pending>()
  let worker: Worker | undefined
  let ready = false
  let count = 0

  const stop = () => {
    worker?.terminate()
    worker = undefined
    ready = false
    pending.clear()
  }

  /** The worker didn't load, or ran out of memory. The next job gets a new one. */
  const fail = () => {
    const type = ready ? "failed" : "unloaded"
    const jobs = [...pending.values()]
    stop()
    jobs.forEach(({ settle }) => settle({ type }))
  }

  const finish = (id: number, answer: Answer) => {
    const job = pending.get(id)
    pending.delete(id)
    // A broken file can leave the engine in a state that would spoil the next one.
    const isSpoiled =
      answer.type === "failed" ||
      (answer.type === "checked" && "problem" in answer.check && answer.check.problem === "damaged")
    if (isSpoiled && pending.size === 0) stop()
    job?.settle(answer)
  }

  const send = (id: number, job: Job) => worker?.postMessage({ id, job } satisfies Request)

  const start = (): Worker => {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    started.addEventListener("message", ({ data }: MessageEvent<Response>) => {
      if (data.type === "ready") {
        ready = true
        onReady()
        pending.forEach(({ job }, id) => send(id, job))
      } else if (data.type === "progress") {
        pending.get(data.id)?.report(data.share)
      } else {
        finish(data.id, data)
      }
    })
    started.addEventListener("error", fail)
    return started
  }

  const run = (job: Job, report: (share: number) => void = () => {}): Promise<Result> =>
    new Promise((settle) => {
      count += 1
      pending.set(count, { job, settle, report })
      worker ??= start()
      // Until the engine has arrived, nothing in the worker listens. A job sent now would be lost.
      if (ready) send(count, job)
    })

  return {
    check: (file) => run({ type: "check", file }),
    compress: (file, strength, report) => run({ type: "compress", file, strength }, report),
    stop,
  }
}
