import { describe, expect, it } from "@trustytoolkit/utils/test"

import { usualResolution } from "./resolution.ts"

describe("the resolution for printing", () => {
  it.each([
    [72, 72, true],
    // As a PNG has it, by the meter.
    [3779 * 0.0254, 96, true],
    [11_811 * 0.0254, 300, true],
    [118 * 2.54, 300, true],
    [254, 240, false],
    [1, 72, false],
    [25_400, 1200, false],
  ])("of %f becomes %i", (before, value, same) => {
    expect(usualResolution(before, before)).toEqual({ value, same })
  })

  it.each([
    [0, 0],
    [25_401, 25_401],
    [72, 144],
  ])("isn't kept if it is %f by %f", (across, down) => {
    expect(usualResolution(across, down)).toBeUndefined()
  })
})
