import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { fit } from "./fit.ts"

const plain = { width: 113, bars: [{ x: 11, y: 4, width: 1, height: 70 }] }
const halves = { width: 150.5, bars: [{ x: 15, y: 9, width: 2.5, height: 65 }] }

describe("the size of the preview", () => {
  it("gives each module whole pixels of the screen", () => {
    expect(fit(plain, 600, 1)).toEqual({ module: 3, isCramped: false })
    expect(fit(plain, 300, 1)).toEqual({ module: 2, isCramped: false })
    expect(fit(plain, 300, 2)).toEqual({ module: 2.5, isCramped: false })
    expect(fit(halves, 600, 1)).toEqual({ module: 2, isCramped: false })
    expect(fit(halves, 600, 2)).toEqual({ module: 3, isCramped: false })
  })

  context("when there is too little room", () => {
    it("still fits, and says so", () => {
      expect(fit(plain, 200, 1)).toEqual({ module: 1, isCramped: true })
      expect(fit(plain, 56.5, 1)).toEqual({ module: 0.5, isCramped: true })
      expect(fit(halves, 280, 1).module * 150.5).toBeCloseTo(280)
    })
  })
})
