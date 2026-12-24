import { describe, expect, it } from "@trustytoolkit/utils/test"

import { usualResolution } from "./resolution.ts"

describe("the resolution for printing", () => {
  it.each([
    [72, "inch", 1, 72, true],
    [301, "inch", 1, 300, false],
    [1, "inch", 1, 72, false],
    [25_400, "inch", 1, 1200, false],
    [118, "centimeter", 2.54, 300, true],
    [100, "centimeter", 2.54, 240, false],
    [3779, "meter", 0.0254, 96, true],
    [3780, "meter", 0.0254, 96, true],
    [3781, "meter", 0.0254, 96, false],
  ])("of %i to the %s becomes a usual one", (before, _, inch, value, same) => {
    expect(usualResolution(before, before, inch)).toEqual({ value, same })
  })

  it.each([
    [0, 0],
    [25_401, 25_401],
    [72, 144],
  ])("isn't kept if it is %f by %f", (across, down) => {
    expect(usualResolution(across, down, 1)).toBeUndefined()
  })
})
