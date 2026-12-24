import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { shareOf } from "./preview.ts"

describe("shareOf", () => {
  it("keeps a small picture, and fits a large one into 1600 pixels", () => {
    expect(shareOf({ width: 1200, height: 800 })).toBe(1)
    expect(shareOf({ width: 8000, height: 6000 })).toBe(0.2)
  })

  context("when a picture is long and narrow", () => {
    it("keeps enough of its short side, as far as a page can show that", () => {
      expect(shareOf({ width: 1080, height: 20_000 })).toBe(0.08)
      const share = shareOf({ width: 1080, height: 20_000 }, 480)
      expect(share * 1080).toBeGreaterThan(450)
      expect(share ** 2 * 1080 * 20_000).toBeLessThanOrEqual(4_000_001)
      expect(shareOf({ width: 30_000, height: 10 }, 480)).toBe(1)
      expect(shareOf({ width: 65_534, height: 10 }, 480)).toBeCloseTo(0.5)
    })
  })
})
