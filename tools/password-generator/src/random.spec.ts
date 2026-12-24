import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { pick } from "./random.ts"

afterEach(() => vi.restoreAllMocks())

describe("pick", () => {
  it("picks each number about as often as the others", () => {
    const counts = Array.from({ length: 10 }, () => 0)
    for (let index = 0; index < 100_000; index += 1) counts[pick(10)]! += 1
    // The usual distance is 95. Seven times that doesn't happen by chance.
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(665)
  })

  context("when the source gives a number from the uneven end of its range", () => {
    it("draws again", () => {
      const values = [2 ** 32 - 1, 2 ** 32 - 6, 12]
      vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
        ;(array as Uint32Array)[0] = values.shift() ?? 0
        return array
      })
      // 4,294,967,290 is the last multiple of ten in the range.
      expect(pick(10)).toBe(2)
      expect(values).toEqual([])
    })
  })

  it.each([0, -1, 1.5, 2 ** 33])("refuses to pick out of %d", (count) => {
    expect(() => pick(count)).toThrow("Nothing to pick from.")
  })
})
