import { describe, expect, it } from "@trustytoolkit/utils/test"

import { strengthOf } from "./strength.ts"

describe("strengthOf", () => {
  it.each([
    [0, "weak"],
    [49.9, "weak"],
    [50, "fair"],
    [74.9, "fair"],
    [75, "strong"],
    [127.9, "strong"],
    [128, "ample"],
  ] as const)("calls %d bits %s", (bits, strength) => {
    expect(strengthOf(bits)).toBe(strength)
  })
})
