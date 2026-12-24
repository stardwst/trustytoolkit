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
    expect([...withResolution(jpeg, "jpg", 300)]).toEqual([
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
    expect(withResolution(jpeg, "jpg", 300)).toBe(jpeg)
  })

  it("notes them in a PNG too, right behind its header", () => {
    const png = Uint8Array.from({ length: 50 }, (_, index) => index)
    const noted = withResolution(png, "png", 300)
    expect([...noted.subarray(0, 33)]).toEqual([...png.subarray(0, 33)])
    expect([...noted.subarray(33 + 21)]).toEqual([...png.subarray(33)])
    const part = new DataView(noted.buffer, 33, 21)
    expect(part.getUint32(0)).toBe(9)
    expect(new TextDecoder().decode(noted.subarray(37, 41))).toBe("pHYs")
    // Dots per meter, across and down.
    expect([part.getUint32(8), part.getUint32(12), part.getUint8(16)]).toEqual([11_811, 11_811, 1])
  })
})
