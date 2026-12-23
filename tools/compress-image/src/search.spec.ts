import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { fit } from "./search.ts"

/** A codec whose files grow with the quality, and a count of how often it had to write one. */
const codec = (size: (value: number) => number) => {
  const tried: number[] = []
  const attempt = (value: number) => {
    tried.push(value)
    return Promise.resolve({ value, size: size(value) })
  }
  return { tried, attempt }
}

const search = (size: (value: number) => number, limit: number) => {
  const { tried, attempt } = codec(size)
  const best = { value: 50, size: size(50) }
  const range = { low: 50, best, high: 90, over: size(90), limit }
  return fit(range, attempt).then((result) => ({ result, tried }))
}

describe("fit", () => {
  it("comes close under the limit in a few tries", async () => {
    const { result, tried } = await search((value) => value ** 1.6, 900)
    expect(result.size).toBeLessThanOrEqual(900)
    expect(result.size).toBeGreaterThan(900 * 0.93)
    expect(tried.length).toBeLessThanOrEqual(3)
  })

  context("when the size grows in an odd way", () => {
    it("still never goes over", async () => {
      const { result, tried } = await search((value) => (value < 71 ? 100 : 5000), 1000)
      expect(result.size).toBe(100)
      expect(tried.length).toBeLessThanOrEqual(5)
    })
  })

  context("when what it starts with is close enough", () => {
    it("tries nothing else", async () => {
      const { tried } = await search((value) => value, 51)
      expect(tried).toEqual([])
    })
  })
})
