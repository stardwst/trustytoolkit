import { assets } from "@trustytoolkit/pdf/reader/assets"
import { lend } from "@trustytoolkit/pdf/reader/lending"
import { readFrom, type Library, type Reader } from "@trustytoolkit/pdf/reader/library"

import type { Check } from "./pdf.ts"
import type { Job, Lending, Message, Request, Response, Result } from "./protocol.ts"
import type { Format, Settings } from "./settings.ts"

/** Why a job failed, where that is known. `unsupported` if the browser can't use what a page needs. */
export type Reason = "unloaded" | "missing" | "unsupported" | { page: number } | undefined

export class Failure extends Error {
  readonly reason: Reason

  constructor(reason?: Reason) {
    super("The job failed.")
    this.reason = reason
  }
}

type Pending = { settle: (response: Response) => void; fail: (reason: Reason) => void }

export type Client = {
  check: (file: File) => Promise<Check>
  convert: (file: File, settings: Settings, report: (share: number) => void) => Promise<Result>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

/**
 * After how many conversions a worker makes way for a new one. The fonts of each stay in its memory, which `fonts.ts` explains,
 * but a new worker for each would cost more: WebKit takes long to clear up after one.
 */
const conversions = 10

/** Runs jobs in a Web Worker, which starts, and loads pdf.js, with the first one. */
export const createClient = (
  format: Format,
  /** Hears when a page has waited a while for something, and when that is over. */
  onWaiting: (isWaiting: boolean) => void,
  library: Pick<Library, "start" | "read"> = assets,
): Client => {
  const pending = new Map<number, Pending>()
  let worker: Worker | undefined
  let count = 0
  let converted = 0
  let port: MessagePort | undefined
  let reader: Reader | undefined

  const end = (reason?: Reason) => {
    worker?.terminate()
    worker = undefined
    port?.close()
    port = undefined
    onWaiting(false)
    converted = 0
    const jobs = [...pending.values()]
    pending.clear()
    jobs.forEach(({ fail }) => fail(reason))
  }

  const start = (): Worker => {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    let loaded = false
    started.addEventListener("message", ({ data }: MessageEvent<Message>) => {
      loaded = true
      if (data.type !== "ready") pending.get(data.id)?.settle(data)
    })
    // The worker didn't load, or ran out of memory. The next job gets a new one.
    started.addEventListener("error", () => end(loaded ? undefined : "unloaded"))
    // The library belongs to the page, so that its download doesn't end with the worker.
    const { port1, port2 } = new MessageChannel()
    port = port1
    reader = readFrom(library, (isWaiting) => {
      if (port === port1) onWaiting(isWaiting)
    })
    lend(library.start, reader.read, port1)
    started.postMessage({ library: port2 } satisfies Lending, [port2])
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
          if (response.type === "unloaded") {
            end("unloaded")
            return
          }
          pending.delete(id)
          resolve(response)
        },
        fail: (reason) => reject(new Failure(reason)),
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
    convert: async (file, settings, report) => {
      const response = await run({ type: "convert", file, format, settings }, report)
      converted += 1
      // Not because of a failure, as the server might see that a new worker is loaded. Ending the
      // worker would also end what waits in it.
      if (converted >= conversions && pending.size === 0) end()
      if (response.type === "converted") return response.result
      if (response.type === "missing") {
        throw new Failure(reader?.missing()?.isUnsupported ? "unsupported" : "missing")
      }
      const page = response.type === "failed" ? response.page : undefined
      throw new Failure(page === undefined ? undefined : { page })
    },
    stop: () => end(),
  }
}
