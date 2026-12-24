import { describe, expect, it } from "@trustytoolkit/utils/test"

import { finish, pace, type Work } from "./work.ts"

const counting = function* (from: number, wait = 0): Work<number> {
  for (let left = from; left > 0; left -= 1) {
    const end = performance.now() + wait
    while (performance.now() < end);
    yield
  }
  return from
}

describe("finish", () => {
  it("gives the result", () => {
    expect(finish(counting(3))).toBe(3)
  })
})

describe("pace", () => {
  it("gives the result", async () => {
    expect(await pace(counting(3))).toBe(3)
  })

  it("lets others have a turn, and ends when it is told to", async () => {
    const control = new AbortController()
    setTimeout(() => control.abort(), 0)
    await expect(pace(counting(1000, 10), control.signal)).rejects.toThrow()
  })
})
