type Report = (share: number) => void

/** What a worker can do, by name. A `File` is only a reference, so passing one copies nothing. */
type Handlers = Record<string, (input: never, report: Report) => Promise<unknown>>

type Input<Handler> = Handler extends (input: infer Value, report: Report) => unknown
  ? Value
  : never

type Output<Handler> = Handler extends (...args: never[]) => Promise<infer Value> ? Value : never

type Request = { id: number; name: string; input: unknown }

/** The worker's own code didn't come, so nothing can be said about any file. */
export class Unloaded extends Error {}

/** `ready` says that the worker's code has loaded, and is sent before anything else. */
type Message = Response | { type: "ready" }

type Response = { id: number } & (
  | { type: "progress"; share: number }
  | { type: "done"; output: unknown }
  | { type: "failed" }
)

const reply = (message: Message) => postMessage(message)

/** Runs in the worker: does one job after another, so that only one file takes up memory. */
export const serve = (handlers: Handlers): void => {
  const run = async ({ id, name, input }: Request): Promise<Response> => {
    const handler = handlers[name]
    if (handler === undefined) throw new Error(`There is no job called ${name}.`)
    const output = await handler(input as never, (share) => reply({ id, type: "progress", share }))
    return { id, type: "done", output }
  }

  let last: Promise<void> = Promise.resolve()
  addEventListener("message", ({ data }: MessageEvent<Request>) => {
    last = last
      .then(() => run(data))
      .catch((): Response => ({ id: data.id, type: "failed" }))
      .then(reply)
  })
  reply({ type: "ready" })
}

export type Client<Jobs> = {
  run: <Name extends keyof Jobs & string>(
    name: Name,
    input: Input<Jobs[Name]>,
    report?: Report,
  ) => Promise<Output<Jobs[Name]>>
  /** Resolves once the worker's code is there, before any job is done. Starts the worker if need be. */
  loaded: () => Promise<void>
  /** Ends whatever is still going on. Its promises are rejected. */
  stop: () => void
}

type Pending = { report: Report; resolve: (output: unknown) => void; fail: (error: Error) => void }

/** Runs jobs in a worker, which starts, and loads what it needs, with the first one. */
export const connect = <Jobs>(start: () => Worker): Client<Jobs> => {
  const pending = new Map<number, Pending>()
  let worker: Worker | undefined
  let ready = Promise.resolve()
  let turnAway: ((error: Error) => void) | undefined
  let count = 0

  const end = (error: Error) => {
    worker?.terminate()
    worker = undefined
    turnAway?.(error)
    const jobs = [...pending.values()]
    pending.clear()
    jobs.forEach(({ fail }) => fail(error))
  }

  const receive = (data: Response) => {
    const job = pending.get(data.id)
    if (data.type === "progress") {
      job?.report(data.share)
      return
    }
    pending.delete(data.id)
    if (data.type === "done") job?.resolve(data.output)
    else job?.fail(new Error("The job failed."))
  }

  const open = (): Worker => {
    const started = start()
    let loaded = false
    ready = new Promise((resolve, reject) => {
      started.addEventListener("message", () => resolve(), { once: true })
      turnAway = reject
    })
    // Nobody may be waiting for it when it fails.
    ready.catch(() => {})
    started.addEventListener("message", ({ data }: MessageEvent<Message>) => {
      loaded = true
      if (data.type !== "ready") receive(data)
    })
    // The worker didn't load, or ran out of memory. The next job gets a new one.
    started.addEventListener("error", () =>
      end(loaded ? new Error("The worker stopped.") : new Unloaded("The worker didn't load.")),
    )
    return started
  }

  return {
    run: (name, input, report = () => {}) =>
      new Promise((resolve, reject) => {
        count += 1
        pending.set(count, {
          report,
          resolve: resolve as (output: unknown) => void,
          fail: reject,
        })
        worker ??= open()
        worker.postMessage({ id: count, name, input } satisfies Request)
      }),
    loaded: () => {
      worker ??= open()
      return ready
    },
    stop: () => end(new Error("The worker stopped.")),
  }
}
