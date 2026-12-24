import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { createClient } from "./client.ts"
import type { Job, Response } from "./protocol.ts"

/** Stands in for a Web Worker, which Node.js doesn't have, and answers when it is told to. */
class FakeWorker extends EventTarget {
  jobs: Job[] = []
  ended = false

  postMessage(job: Job) {
    this.jobs.push(job)
  }

  terminate() {
    this.ended = true
  }

  answer(data: Response) {
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
}

const start = () => {
  const workers: FakeWorker[] = []
  const client = createClient(() => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker as unknown as Worker
  })
  const latest = (): FakeWorker => {
    const worker = workers.at(-1)
    if (!worker) throw new Error("No worker was started.")
    return worker
  }
  return { client, workers, latest }
}

const [a, b, c] = ["a", "b", "c"].map((name) => new File([name], name)) as [File, File, File]
const signal = new AbortController().signal
const conversion = { outputs: [], losses: [] }
const done: Response = { type: "converted", conversion }

describe("the client", () => {
  it("sends one file at a time, and ends the worker after the last", async () => {
    const { client, workers, latest } = start()
    const results = Promise.all([client.convert(a, signal), client.convert(b, signal)])
    expect(latest().jobs).toEqual([{ type: "convert", file: a }])
    latest().answer(done)
    expect(latest().jobs).toHaveLength(2)
    expect(latest().ended).toBe(false)
    latest().answer(done)
    expect(await results).toEqual([conversion, conversion])
    expect(workers.map(({ ended }) => ended)).toEqual([true])
  })

  context("when files are still being looked at", () => {
    it("loads everything at once, and has the same worker for what comes of them", async () => {
      const { client, workers, latest } = start()
      const close = client.open()
      expect(latest().jobs).toEqual([{ type: "load" }])
      latest().answer({ type: "loaded" })
      const result = client.convert(a, signal)
      close()
      expect(latest().jobs).toEqual([{ type: "load" }, { type: "convert", file: a }])
      latest().answer(done)
      expect(await result).toEqual(conversion)
      expect(workers.map(({ ended }) => ended)).toEqual([true])
    })

    it("loads to the end, also when nothing comes of them", () => {
      const { client, workers, latest } = start()
      client.open()()
      expect(latest().ended).toBe(false)
      latest().answer({ type: "loaded" })
      expect(workers.map(({ ended }) => ended)).toEqual([true])
    })

    it("waits for the slower of the two", () => {
      const { client, latest } = start()
      const close = client.open()
      latest().answer({ type: "loaded" })
      expect(latest().ended).toBe(false)
      close()
      expect(latest().ended).toBe(true)
    })
  })

  context("when the worker breaks down over a file", () => {
    it("only gives up that file, and starts a new worker for the next", async () => {
      const { client, workers, latest } = start()
      const first = client.convert(a, signal)
      const second = client.convert(b, signal)
      latest().dispatchEvent(new Event("error"))
      expect(await first).toEqual({ problem: "failed" })
      expect(workers.map(({ ended }) => ended)).toEqual([true, false])
      expect(latest().jobs).toEqual([{ type: "convert", file: b }])
      latest().answer(done)
      expect(await second).toEqual(conversion)
    })
  })

  context("when a file is called off", () => {
    it("ends its conversion and goes on with the others", async () => {
      const { client, workers, latest } = start()
      const [current, waiting] = [new AbortController(), new AbortController()]
      const first = client.convert(a, current.signal)
      const second = client.convert(b, waiting.signal)
      const third = client.convert(c, signal)
      waiting.abort()
      await expect(second).rejects.toThrow()
      expect(workers).toHaveLength(1)
      current.abort()
      await expect(first).rejects.toThrow()
      expect(workers).toHaveLength(2)
      expect(latest().jobs).toEqual([{ type: "convert", file: c }])
      latest().answer(done)
      expect(await third).toEqual(conversion)
    })
  })
})
