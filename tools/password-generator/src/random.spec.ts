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
    // All sizes that the settings can lead to and that don't divide the range, and the word list.
    it.each([
      10, 13, 21, 23, 24, 25, 26, 33, 36, 37, 38, 39, 45, 46, 49, 52, 57, 62, 65, 70, 75, 7776,
    ])("draws again, for %d", (count) => {
      const uneven = 2 ** 32 % count
      expect(uneven).toBeGreaterThan(0)
      const values = [2 ** 32 - 1, 2 ** 32 - uneven, 2 ** 32 - uneven - 1]
      vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
        ;(array as Uint32Array)[0] = values.shift() ?? 0
        return array
      })
      expect(pick(count)).toBe(count - 1)
      expect(values).toEqual([])
    })
  })

  it.each([0, -1, 1.5, 2 ** 33])("refuses to pick out of %d", (count) => {
    expect(() => pick(count)).toThrow("Nothing to pick from.")
  })
})
