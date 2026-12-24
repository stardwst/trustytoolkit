import { afterEach, context, describe, expect, it, vi } from "./test.ts"
import { breathe, connect, serve, Unloaded } from "./worker.ts"

type Listener = (event: { data: unknown }) => void

/** Both ends in one place: what one of them sends, the other hears a moment later. */
const start = () => {
  let toWorker: Listener = () => {}
  let toPage: Listener = () => {}
  vi.stubGlobal("addEventListener", (_: string, listener: Listener) => {
    toWorker = listener
  })
  vi.stubGlobal("postMessage", (data: unknown) => setTimeout(() => toPage({ data })))
  const worker = {
    postMessage: (data: unknown) => setTimeout(() => toWorker({ data })),
    addEventListener: (type: string, listener: Listener) => {
      if (type === "message") toPage = listener
    },
    terminate: () => {},
  }
  return () => worker as unknown as Worker
}

afterEach(() => vi.unstubAllGlobals())

describe("connect and serve", () => {
  it("do one job after another", async () => {
    const jobs = { double: async (value: number) => value * 2 }
    const client = connect<typeof jobs>(start())
    serve(jobs)
    expect(await Promise.all([client.run("double", 2), client.run("double", 3)])).toEqual([4, 6])
  })

  context("when a job is stopped", () => {
    it("ends it in the worker, and goes on with the next", async () => {
      const ended: string[] = []
      const jobs = {
        wait: async (_: string, __: unknown, signal: AbortSignal) => {
          while (!signal.aborted) await breathe() // oxlint-disable-line no-await-in-loop
          ended.push("wait")
        },
        greet: async (name: string) => {
          ended.push("greet")
          return `Hello ${name}`
        },
      }
      const client = connect<typeof jobs>(start())
      serve(jobs)
      const control = new AbortController()
      const long = client.run("wait", "", undefined, control.signal)
      const next = client.run("greet", "you")
      setTimeout(() => control.abort(), 20)
      await expect(long).rejects.toThrow("The job was stopped.")
      expect(await next).toBe("Hello you")
      expect(ended).toEqual(["wait", "greet"])
    })
  })
})

type Jobs = { double: (input: number) => Promise<number> }

/** Stands in for a Web Worker, which Node.js doesn't have. The test says when what happens. */
class FakeWorker extends EventTarget {
  readonly asked: unknown[] = []

  postMessage(request: unknown) {
    this.asked.push(request)
  }

  terminate() {}

  say(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
}

/** A client, and the workers that it has started. */
const startSilent = () => {
  const workers: FakeWorker[] = []
  const client = connect<Jobs>(() => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker as unknown as Worker
  })
  return { client, workers }
}

describe("connect", () => {
  context("when somebody waits until the worker's code is there", () => {
    it("tells them before the first job is done, and starts one worker for both", async () => {
      const { client, workers } = startSilent()
      const order: string[] = []
      const job = client.run("double", 2).then(() => order.push("done"))
      const loaded = client.loaded().then(() => order.push("loaded"))
      workers[0]?.say({ type: "ready" })
      workers[0]?.say({ id: 1, type: "done", output: 4 })
      await Promise.all([job, loaded])
      expect(order).toEqual(["loaded", "done"])
      expect(workers).toHaveLength(1)
    })

    it("says so if it doesn't come, and tries again with a new worker", async () => {
      const { client, workers } = startSilent()
      const failed = client.loaded()
      workers[0]?.dispatchEvent(new Event("error"))
      await expect(failed).rejects.toBeInstanceOf(Unloaded)

      const next = client.loaded()
      workers[1]?.say({ type: "ready" })
      await expect(next).resolves.toBeUndefined()
    })

    it("doesn't let them wait for a worker that was stopped", async () => {
      const { client } = startSilent()
      const loaded = client.loaded()
      client.stop()
      await expect(loaded).rejects.toThrow("The worker stopped.")
    })
  })
})
