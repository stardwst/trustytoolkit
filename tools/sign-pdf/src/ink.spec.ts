import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { draw, type Stroke } from "./ink.ts"

const stroke = (...points: [number, number][]): Stroke => ({
  points: points.map(([x, y]) => [x, y, 0.5]),
  pressed: false,
})

describe("a drawing", () => {
  it("is as big as its ink, not as the area that it was drawn in", () => {
    const { box } = draw([stroke([100, 50], [150, 60], [200, 50])]) ?? expect.fail()
    expect(box.left).toBeGreaterThan(90)
    expect(box.left + box.width).toBeLessThan(210)
    expect(box.height).toBeLessThan(30)
  })

  it("keeps strokes apart, so that they don't cut holes where they cross", () => {
    const art = draw([stroke([0, 0], [100, 100]), stroke([100, 0], [0, 100])])
    expect(art?.paths).toHaveLength(2)
  })

  it("is made of closed outlines", () => {
    const [path] = draw([stroke([0, 0], [50, 20], [100, 0])])?.paths ?? []
    expect(path).toMatch(/^M[-\d. ]+(Q[-\d. ]+)+Z$/)
  })

  context("when the pen only touches the paper", () => {
    it("leaves a dot", () => {
      const { box } = draw([stroke([100, 100])]) ?? expect.fail()
      expect(box.width).toBeGreaterThan(1)
      expect(box.height).toBeGreaterThan(1)
    })
  })

  context("when nothing was drawn", () => {
    it("is nothing", () => {
      expect(draw([])).toBeUndefined()
    })
  })
})
