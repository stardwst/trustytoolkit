import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { latest } from "./latest.ts"

/** Work that ends when the test says so. */
const setup = () => {
  const jobs: { input: string; end: (output: string) => void; fail: (error: Error) => void }[] = []
  const done = vi.fn<(output: string) => void>()
  const failed = vi.fn<(error: unknown) => void>()
  const add = latest(
    (input: string) =>
      new Promise<string>((resolve, reject) => {
        jobs.push({ input, end: resolve, fail: reject })
      }),
    { done, failed },
  )
  return { jobs, done, failed, add }
}

describe("latest", () => {
  context("when inputs come faster than the work", () => {
    it("skips to the newest", async () => {
      const { jobs, done, add } = setup()
      for (const input of ["a", "ab", "abc"]) add(input)
      expect(jobs.map(({ input }) => input)).toEqual(["a"])
      jobs[0]?.end("A")
      await vi.waitFor(() => expect(jobs.map(({ input }) => input)).toEqual(["a", "abc"]))
      jobs[1]?.end("ABC")
      await vi.waitFor(() => expect(done.mock.calls).toEqual([["A"], ["ABC"]]))
    })
  })

  context("when the work fails", () => {
    it("says so, and goes on with the next input", async () => {
      const { jobs, done, failed, add } = setup()
      add("a")
      jobs[0]?.fail(new Error("no"))
      await vi.waitFor(() => expect(failed).toHaveBeenCalledOnce())
      add("b")
      jobs[1]?.end("B")
      await vi.waitFor(() => expect(done).toHaveBeenCalledWith("B"))
    })
  })
})
