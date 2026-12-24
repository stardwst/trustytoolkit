import { describe, expect, it } from "@trustytoolkit/utils/test"

import { shapeOf } from "./shape.ts"

describe("shapeOf", () => {
  it("shows photos and screens as a whole, and scrolls what would become a line", () => {
    expect(shapeOf({ width: 4000, height: 3000 })).toBe("whole")
    expect(shapeOf({ width: 1080, height: 2400 })).toBe("whole")
    expect(shapeOf({ width: 1920, height: 1080 })).toBe("whole")
    expect(shapeOf({ width: 1080, height: 20_000 })).toBe("tall")
    expect(shapeOf({ width: 30_000, height: 10 })).toBe("wide")
  })
})
