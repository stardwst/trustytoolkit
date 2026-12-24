import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { createClient } from "./client.ts"
import type { Request, Result } from "./protocol.ts"
import type { Settings } from "./settings.ts"

const settings: Settings = { quality: "normal", background: "white" }

const result: Result = { pictures: [] }

/** Stands in for a Web Worker, which Node.js doesn't have, and converts whatever it is given. */
class FakeWorker extends EventTarget {
  ended = false

  postMessage({ id, job }: Request) {
    const data =
      job.type === "check"
        ? { id, type: "checked", check: { pages: 1 } }
        : { id, type: "converted", result }
    // Each answer comes by itself, as from a real one.
    setTimeout(() => this.dispatchEvent(new MessageEvent("message", { data })))
  }

  terminate() {
    this.ended = true
  }
}

const start = () => {
  const workers: FakeWorker[] = []
  const make = function make() {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker
  }
  vi.stubGlobal("Worker", make)
  return { client: createClient("jpg"), workers }
}

afterEach(() => vi.unstubAllGlobals())

describe("the client", () => {
  context("when a person converts one file after another", () => {
    it("starts a new worker now and then, as the fonts of every file stay in the old one", async () => {
      const { client, workers } = start()
      const file = new File([], "offer.pdf")
      for (let count = 0; count < 25; count += 1) {
        // One after another, like the person.
        // oxlint-disable-next-line no-await-in-loop
        expect(await client.convert(file, settings, () => {})).toBe(result)
      }
      expect(workers.map(({ ended }) => ended)).toEqual([true, true, false])
    })

    it("first lets the worker do what still waits in it", async () => {
      const { client, workers } = start()
      const file = new File([], "offer.pdf")
      const convert = () => client.convert(file, settings, () => {})
      for (let count = 0; count < 9; count += 1) {
        // oxlint-disable-next-line no-await-in-loop
        await convert()
      }
      const [tenth, check] = await Promise.all([convert(), client.check(file)])
      expect([tenth, check]).toEqual([result, { pages: 1 }])
      expect(workers.map(({ ended }) => ended)).toEqual([false])
      await convert()
      expect(workers.map(({ ended }) => ended)).toEqual([true])
    })
  })
})
