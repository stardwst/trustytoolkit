import { describe, expect, it } from "@trustytoolkit/utils/test"

import { uprightSize } from "./picture.ts"

describe("uprightSize", () => {
  it("swaps the sides of a photo that lies on its side", () => {
    expect(uprightSize({ width: 4, height: 3, orientation: 3 })).toEqual({ width: 4, height: 3 })
    expect(uprightSize({ width: 4, height: 3, orientation: 6 })).toEqual({ width: 3, height: 4 })
  })
})
