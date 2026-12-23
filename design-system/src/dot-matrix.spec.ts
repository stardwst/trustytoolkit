import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { matrix } from "./dot-matrix.ts"

describe("the dot matrix", () => {
  context("when a tool occupies the center", () => {
    it("leaves its content clear, with the same grid in the margins", () => {
      const panel = { left: 250, right: 750, top: 100, bottom: 700 }
      const open = matrix(1000, 800, [])
      const working = matrix(1000, 800, [panel])
      expect(working.filter((dot) => dot.x <= 80)).toEqual(open.filter((dot) => dot.x <= 80))
      expect(working.some(({ x, y }) => x >= 250 && x <= 750 && y >= 100 && y <= 700)).toBe(false)
    })
  })
})
