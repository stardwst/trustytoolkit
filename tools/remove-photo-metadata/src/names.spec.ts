import { describe, expect, it } from "@trustytoolkit/utils/test"

import { hasDate, rename } from "./names.ts"

describe("rename", () => {
  it("says that the photo is clean, and keeps the ending", () => {
    expect(rename("beach.JPG", "jpeg")).toBe("beach-clean.JPG")
    expect(rename("IMG_1.HEIC", "heic")).toBe("IMG_1-clean.HEIC")
    expect(rename("my.holiday.webp", "webp")).toBe("my.holiday-clean.webp")
  })

  it("replaces an ending that isn't the format's", () => {
    expect(rename("IMG_1.jpg", "heic")).toBe("IMG_1-clean.heic")
    expect(rename("photo", "png")).toBe("photo-clean.png")
  })
})

describe("hasDate", () => {
  it("knows the names that phones and messengers give", () => {
    for (const name of [
      "IMG_20240503_140509.jpg",
      "Screenshot 2024-05-03 at 14.05.png",
      "20240503140509.jpg",
      "photo 03.05.2024.jpg",
      "5-13-2024.jpg",
      "2024-5-3.jpg",
      "FB_IMG_1714745109000.jpg",
      "1714745109123.jpg",
    ]) {
      expect(hasDate(name), name).toBe(true)
    }
  })

  it("isn't misled by other numbers", () => {
    for (const name of [
      "IMG_0001.HEIC",
      "1920x1080.png",
      "20249999.jpg",
      "v1.2.3.png",
      "9781234567897.jpg",
      "40.13.2024.jpg",
    ]) {
      expect(hasDate(name), name).toBe(false)
    }
  })
})
