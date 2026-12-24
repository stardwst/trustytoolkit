import { describe, expect, it } from "@trustytoolkit/utils/test"

import { startOf, step, undo } from "./history.ts"

describe("the steps that people take", () => {
  it("can be taken back, one by one, to the original order", () => {
    const moved = step(step(startOf(3), [2, 1, 3]), [3, 2, 1])
    expect(moved.order).toEqual([3, 2, 1])
    expect(undo(moved).order).toEqual([2, 1, 3])
    expect(undo(undo(moved))).toEqual(startOf(3))
    expect(undo(startOf(3))).toEqual(startOf(3))
  })

  it("don't count if they change nothing", () => {
    expect(step(startOf(3), [1, 2, 3])).toEqual(startOf(3))
  })
})
