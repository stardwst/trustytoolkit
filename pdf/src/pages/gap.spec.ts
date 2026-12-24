import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { gapAt, type Box } from "./gap.ts"

/** Two rows of three boxes, 10 wide and high, 2 apart. The last place is empty. */
const boxes: Box[] = Array.from({ length: 5 }, (_, index) => {
  const left = (index % 3) * 12
  const top = Math.floor(index / 3) * 12
  return { left, top, right: left + 10, bottom: top + 10 }
})

describe("where something is dropped", () => {
  it.each([
    { point: { x: 2, y: 5 }, gap: 0 },
    { point: { x: 8, y: 5 }, gap: 1 },
    { point: { x: 14, y: 5 }, gap: 1 },
    { point: { x: 33, y: 5 }, gap: 3 },
    { point: { x: 2, y: 15 }, gap: 3 },
    // Beside, above and below them, and where a box is missing.
    { point: { x: -50, y: 5 }, gap: 0 },
    { point: { x: 90, y: 5 }, gap: 3 },
    { point: { x: 33, y: 20 }, gap: 5 },
    { point: { x: 2, y: 90 }, gap: 3 },
  ])("has $gap boxes in front of it at $point.x, $point.y", ({ point, gap }) => {
    expect(gapAt(boxes, point)).toBe(gap)
  })

  context("when the boxes go from right to left", () => {
    it("takes the other half", () => {
      expect(gapAt(boxes, { x: 2, y: 5 }, true)).toBe(1)
      expect(gapAt(boxes, { x: 8, y: 5 }, true)).toBe(0)
    })
  })

  context("when there are no boxes", () => {
    it("has none in front of it", () => {
      expect(gapAt([], { x: 1, y: 1 })).toBe(0)
    })
  })
})
