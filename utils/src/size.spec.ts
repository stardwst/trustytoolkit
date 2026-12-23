import { fileSize } from "./size.ts"
import { context, describe, expect, it } from "./test.ts"

describe("fileSize", () => {
  it("picks the unit that suits the size", () => {
    expect(fileSize(1000, "en")).toBe("1 kB")
    expect(fileSize(11_517_383, "en")).toBe("11.5 MB")
    expect(fileSize(2_000_000_000, "en")).toBe("2 GB")
    expect(fileSize(2_000_000_000_000, "en")).toBe("2,000 GB")
  })

  it("writes numbers the way the language does", () => {
    expect(fileSize(1_440_000, "pl")).toContain("1,44")
  })

  context("when the file is smaller than a kilobyte", () => {
    it("counts the bytes, in the plural unless there is only one", () => {
      expect(fileSize(0, "en")).toBe("0 bytes")
      expect(fileSize(1, "en")).toBe("1 byte")
      expect(fileSize(975, "en")).toBe("975 bytes")
    })
  })
})
