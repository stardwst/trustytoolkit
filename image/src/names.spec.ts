import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { distinct, rename } from "./names.ts"

describe("rename", () => {
  it("says what was done, and keeps the ending", () => {
    expect(rename("photo.JPEG", "compressed", "jpeg")).toBe("photo-compressed.JPEG")
    expect(rename("my.cat.png", "10x20", "png")).toBe("my.cat-10x20.png")
  })

  context("when the ending is wrong or missing", () => {
    it("uses the format's own", () => {
      expect(rename("photo.png", "compressed", "jpeg")).toBe("photo-compressed.jpg")
      expect(rename("photo", "compressed", "webp")).toBe("photo-compressed.webp")
    })
  })
})

describe("distinct", () => {
  it("numbers names that repeat, whatever their case", () => {
    expect(distinct(["a.png", "b.png", "A.png", "a.png"])).toEqual([
      "a.png",
      "b.png",
      "A (2).png",
      "a (3).png",
    ])
  })
})
