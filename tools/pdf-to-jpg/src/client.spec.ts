import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { createClient } from "./client.ts"
import type { Request, Result } from "./protocol.ts"

const result: Result = { pictures: [] }

/** Stands in for a Web Worker, which Node.js doesn't have, and converts whatever it is given. */
class FakeWorker extends EventTarget {
  ended = false

  postMessage({ id }: Request) {
    const data = { id, type: "converted", result }
    queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", { data })))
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
  return { client: createClient(), workers }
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
        expect(await client.convert(file, "normal", () => {})).toBe(result)
      }
      expect(workers.map(({ ended }) => ended)).toEqual([true, true, false])
    })
  })
})
