import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { dress, flatten } from "./jpeg.ts"

const text = (value: string): number[] => [...new TextEncoder().encode(value)]

const segment = (marker: number, content: number[]): number[] => [
  0xff,
  marker,
  (content.length + 2) >> 8,
  (content.length + 2) & 0xff,
  ...content,
]

const jfif = segment(0xe0, text("JFIF\0"))
const pixels = [...segment(0xdb, [1, 2, 3]), 0xff, 0xda, 0xff, 0xe1, 9, 0xff, 0xd9]
const plain = Uint8Array.from([0xff, 0xd8, ...jfif, ...pixels])

const bytesOf = async (blob: Blob): Promise<number[]> => [
  ...new Uint8Array(await blob.arrayBuffer()),
]

const profileSegment = (content: number[], index = 1, count = 1): number[] =>
  segment(0xe2, [...text("ICC_PROFILE\0"), index, count, ...content])

describe("finishing a JPG", () => {
  context("when the picture has neither details nor a color profile", () => {
    it("leaves the JPG as it is", async () => {
      expect(await bytesOf(dress(plain, {}))).toEqual([...plain])
    })
  })

  context("when the picture has both", () => {
    it("puts them before the pixels, and changes nothing else", async () => {
      const dressed = dress(plain, {
        profile: Uint8Array.of(7, 8),
        details: Uint8Array.of(5, 6),
      })
      expect(await bytesOf(dressed)).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...segment(0xe1, [...text("Exif\0\0"), 5, 6]),
        ...profileSegment([7, 8]),
        ...pixels,
      ])
    })
  })

  context("when the browser put in a color profile of its own", () => {
    it("replaces it only with the picture's", async () => {
      const own = Uint8Array.from([0xff, 0xd8, ...jfif, ...profileSegment([1]), ...pixels])
      expect(await bytesOf(dress(own, {}))).toEqual([...own])
      expect(await bytesOf(dress(own, { profile: Uint8Array.of(2) }))).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...profileSegment([2]),
        ...pixels,
      ])
    })
  })

  context("when a color profile is too long for one segment", () => {
    it("spreads it over several", async () => {
      const profile = Uint8Array.from({ length: 70_000 }, (_, index) => index % 251)
      const room = 65_519
      expect(await bytesOf(dress(plain, { profile }))).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...profileSegment([...profile.subarray(0, room)], 1, 2),
        ...profileSegment([...profile.subarray(room)], 2, 2),
        ...pixels,
      ])
    })
  })

  context("when the details are longer than a JPG can hold", () => {
    it("leaves them out", async () => {
      expect(await bytesOf(dress(plain, { details: new Uint8Array(65_530) }))).toEqual([...plain])
    })
  })
})

describe("flattening", () => {
  it("lays see-through pixels on white and says so", () => {
    const row = Uint8ClampedArray.of(10, 20, 30, 255, 0, 0, 0, 0, 0, 100, 200, 51)
    expect(flatten(row)).toBe(true)
    expect([...row]).toEqual([10, 20, 30, 255, 255, 255, 255, 255, 204, 224, 244, 255])
  })

  it("leaves a solid picture alone", () => {
    const row = Uint8ClampedArray.of(1, 2, 3, 255)
    expect(flatten(row)).toBe(false)
    expect([...row]).toEqual([1, 2, 3, 255])
  })
})
