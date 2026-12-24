import { describe, expect, it } from "@trustytoolkit/utils/test"

import { placesFor } from "./keys.ts"

/** Three rows: 1 to 4, 5 to 8, and 9 and 10. */
const grid = { count: 10, columns: 4, isRightToLeft: false }

describe("placesFor", () => {
  it.each([
    ["ArrowLeft", 6, -1],
    ["ArrowRight", 6, 1],
    ["ArrowUp", 6, -4],
    ["ArrowDown", 6, 4],
    ["Home", 6, -5],
    ["End", 6, 4],
    ["ArrowUp", 3, 0],
    ["ArrowDown", 9, 0],
    // There is a row below, though it is shorter.
    ["ArrowDown", 8, 4],
  ])("says where %s leads from page %i", (key, place, places) => {
    expect(placesFor(key, place, grid)).toBe(places)
  })

  it("follows the way that an arrow points where pages go from right to left", () => {
    const mirrored = { ...grid, isRightToLeft: true }
    expect(placesFor("ArrowLeft", 6, mirrored)).toBe(1)
    expect(placesFor("ArrowRight", 6, mirrored)).toBe(-1)
    expect(placesFor("ArrowDown", 6, mirrored)).toBe(4)
  })

  it("leaves other keys alone", () => {
    expect(placesFor("a", 6, grid)).toBeUndefined()
  })
})
