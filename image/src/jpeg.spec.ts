import { describe, expect, it } from "@trustytoolkit/utils/test"

import { concat, jpeg } from "./fixtures.ts"
import { chromaOf, jpegSegments } from "./jpeg.ts"

/** A header for 8 by 8 pixels, with how each of the three colors is sampled. */
const header = (...samplings: number[]) =>
  concat(
    [0xff, 0xd8, 0xff, 0xc4, 0, 4, 0, 0, 0xff, 0xff, 0xc2, 0, 8 + samplings.length * 3],
    [8, 0, 8, 0, 8, samplings.length],
    samplings.flatMap((sampling, index) => [index + 1, sampling, 0]),
  )

describe("chromaOf", () => {
  it("tells whether 2 by 2 pixels share a color", () => {
    expect(chromaOf(header(0x22, 0x11, 0x11))).toBe(2)
    expect(chromaOf(header(0x11, 0x11, 0x11))).toBe(1)
  })

  it("counts as fine what is only coarse in one direction, gray or not to be read", () => {
    expect(chromaOf(header(0x21, 0x11, 0x11))).toBe(1)
    expect(chromaOf(header(0x22))).toBe(1)
    expect(chromaOf(header(0x22, 0x11, 0x11).subarray(0, 9))).toBe(1)
  })
})

describe("jpegSegments", () => {
  it("lists what comes before the pixels", () => {
    const markers = Array.from(jpegSegments(jpeg()), ({ marker }) => marker)
    expect(markers).toEqual([0xe0, 0xe1, 0xe1, 0xe2, 0xe2, 0xfe, 0xdb])
  })
})
