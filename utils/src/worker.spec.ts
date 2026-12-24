import { afterEach, context, describe, expect, it, vi } from "./test.ts"
import { breathe, connect, serve } from "./worker.ts"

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
