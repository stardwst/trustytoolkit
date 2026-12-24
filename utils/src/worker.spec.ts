import { context, describe, expect, it } from "./test.ts"
import { connect, Unloaded } from "./worker.ts"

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

const start = () => {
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
      const { client, workers } = start()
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
      const { client, workers } = start()
      const failed = client.loaded()
      workers[0]?.dispatchEvent(new Event("error"))
      await expect(failed).rejects.toBeInstanceOf(Unloaded)

      const next = client.loaded()
      workers[1]?.say({ type: "ready" })
      await expect(next).resolves.toBeUndefined()
    })

    it("doesn't let them wait for a worker that was stopped", async () => {
      const { client } = start()
      const loaded = client.loaded()
      client.stop()
      await expect(loaded).rejects.toThrow("The worker stopped.")
    })
  })
})
