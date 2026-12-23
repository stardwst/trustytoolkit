import { describe, expect, it } from "@trustytoolkit/utils/test"

import { formatSize } from "./size.ts"

describe("formatSize", () => {
  it("picks the unit that suits the size", () => {
    expect(formatSize(0, "en")).toBe("0 byte")
    expect(formatSize(999, "en")).toBe("999 byte")
    expect(formatSize(1000, "en")).toBe("1 kB")
    expect(formatSize(11_517_383, "en")).toBe("11.5 MB")
    expect(formatSize(2_000_000_000, "en")).toBe("2 GB")
  })

  it("writes numbers the way the language does", () => {
    expect(formatSize(1_440_000, "pl")).toContain("1,44")
  })
})
