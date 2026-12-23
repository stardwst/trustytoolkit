import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { hasFewColors, shrink, type Bitmap } from "./pixels.ts"

const gray = (width: number, height: number, ...data: number[]): Bitmap => ({
  width,
  height,
  components: 1,
  stride: width,
  data: Uint8Array.from(data),
})

describe("shrink", () => {
  it("averages the pixels that become one", () => {
    const image = gray(4, 2, 0, 100, 200, 200, 100, 200, 200, 200)
    expect([...shrink(image, { width: 2, height: 1 })]).toEqual([100, 200])
  })

  it("splits a pixel that falls between two new ones", () => {
    expect([...shrink(gray(3, 1, 0, 90, 240), { width: 2, height: 1 })]).toEqual([30, 190])
    expect([...shrink(gray(1, 3, 0, 90, 240), { width: 1, height: 2 })]).toEqual([30, 190])
  })

  it("keeps the components of a color apart, and skips what pads a line", () => {
    const image: Bitmap = {
      width: 2,
      height: 1,
      components: 3,
      stride: 8,
      data: Uint8Array.from([10, 20, 30, 30, 40, 50, 255, 255]),
    }
    expect([...shrink(image, { width: 1, height: 1 })]).toEqual([20, 30, 40])
  })
})

describe("hasFewColors", () => {
  it("counts each color once", () => {
    const image = gray(4, 1, 1, 2, 1, 2)
    expect(hasFewColors(image, 2)).toBe(true)
    expect(hasFewColors(image, 1)).toBe(false)
  })

  context("when lines are padded", () => {
    it("leaves the padding out", () => {
      const image = { ...gray(1, 2, 5, 9, 5, 8), stride: 2 }
      expect(hasFewColors(image, 1)).toBe(true)
    })
  })
})
