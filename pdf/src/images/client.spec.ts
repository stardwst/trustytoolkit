import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { createClient, type Client } from "./client.ts"
import type { Lending, Request, Response, Result } from "./protocol.ts"
import type { Settings } from "./settings.ts"

const settings: Settings = { quality: "normal", background: "white" }

const result: Result = { pictures: [] }

/** What goes wrong with the next conversions. */
const problems: ((id: number) => Response)[] = []

/** Stands in for a Web Worker, which Node.js doesn't have, and converts whatever it is given. */
class FakeWorker extends EventTarget {
  ended = false

  postMessage(message: Request | Lending) {
    if ("library" in message) return
    const { id, job } = message
    const data: Response =
      job.type === "check"
        ? { id, type: "checked", check: { pages: 1 } }
        : (problems.shift()?.(id) ?? { id, type: "converted", result })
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
  const onWaiting = vi.fn<(isWaiting: boolean) => void>()
  const library = { start: vi.fn<() => void>(), read: async () => new Uint8Array() }
  return { client: createClient("jpg", onWaiting, library), workers, library }
}

afterEach(() => {
  vi.unstubAllGlobals()
  problems.length = 0
})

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

  context("when something that a page needs isn't there", () => {
    const file = new File([], "offer.pdf")
    const convert = (client: Client) => client.convert(file, settings, () => {})

    it("keeps the worker, and asks for nothing", async () => {
      const { client, workers, library } = start()
      problems.push((id) => ({ id, type: "missing" }))
      await expect(convert(client)).rejects.toMatchObject({ reason: "missing" })
      expect(await convert(client)).toBe(result)
      // Either would tell the server that this PDF needs something.
      expect(library.start).not.toHaveBeenCalled()
      expect(workers.map(({ ended }) => ended)).toEqual([false])
    })
  })

  context("when a page can't be drawn", () => {
    it("names it, and keeps the worker", async () => {
      const { client, workers } = start()
      problems.push((id) => ({ id, type: "failed", page: 2 }))
      const converting = client.convert(new File([], "offer.pdf"), settings, () => {})
      await expect(converting).rejects.toMatchObject({ reason: { page: 2 } })
      expect(workers.map(({ ended }) => ended)).toEqual([false])
    })

    it("counts it like any other conversion, as the server may see a new worker", async () => {
      const { client, workers } = start()
      const file = new File([], "offer.pdf")
      for (let count = 0; count < 10; count += 1) {
        problems.push((id) => ({ id, type: "failed", page: 2 }))
        // oxlint-disable-next-line no-await-in-loop
        await client.convert(file, settings, () => {}).catch(() => {})
      }
      expect(workers.map(({ ended }) => ended)).toEqual([true])
    })
  })
})
