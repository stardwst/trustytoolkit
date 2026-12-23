import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { scaleFor, withResolution } from "./resolution.ts"

const a4 = { width: 595, height: 842 }

describe("scaleFor", () => {
  it("gives a usual page the dots per inch that were picked", () => {
    expect(scaleFor(a4, "normal")).toEqual({ scale: 150 / 72, reduced: false })
    expect(scaleFor(a4, "high")).toEqual({ scale: 300 / 72, reduced: false })
  })

  context("when a page is as big as a poster", () => {
    it("keeps the image to a size that a phone can hold, and says so", () => {
      const poster = { width: 2384, height: 3370 }
      const { scale, reduced } = scaleFor(poster, "high")
      expect(reduced).toBe(true)
      expect(poster.width * scale * poster.height * scale).toBeCloseTo(16_000_000, 0)
    })

    it("keeps the longer side of a banner within what a canvas can be", () => {
      const { scale, reduced } = scaleFor({ width: 14_400, height: 100 }, "normal")
      expect(reduced).toBe(true)
      expect(14_400 * scale).toBeCloseTo(16_000)
    })
  })
})

describe("withResolution", () => {
  const letters = (text: string) => [...text].map((letter) => letter.charCodeAt(0))
  const start = [0xff, 0xd8, 0xff, 0xe0, 0, 16]

  it("notes the dots per inch and changes nothing else", () => {
    const jpeg = new Uint8Array([...start, ...letters("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0, 7])
    expect([...withResolution(jpeg, 300)]).toEqual([
      ...start,
      ...letters("JFIF\0"),
      1,
      1,
      1,
      1,
      44,
      1,
      44,
      0,
      0,
      7,
    ])
  })

  it("leaves a JPEG alone that has no place for it", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 4, 1, 2, 3, 4, 5, 6])
    expect(withResolution(jpeg, 300)).toBe(jpeg)
  })
})
