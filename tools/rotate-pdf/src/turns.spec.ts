import { describe, expect, it } from "@trustytoolkit/utils/test"

import { turnPages, type Direction, type Turns } from "./turns.ts"

const turned = (...directions: Direction[]) =>
  directions.reduce<Turns>((turns, direction) => turnPages(turns, [2], direction), new Map())

describe("turning pages", () => {
  it("goes a quarter further each time", () => {
    expect([...turned("right")]).toEqual([[2, 90]])
    expect([...turned("right", "right")]).toEqual([[2, 180]])
    expect([...turned("left")]).toEqual([[2, 270]])
  })

  it("forgets a page that is back where it was", () => {
    expect(turned("right", "left").size).toBe(0)
    expect(turned("left", "left", "left", "left").size).toBe(0)
  })
})
