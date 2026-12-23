import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Pixels, Strip } from "./pixels.ts"
import { scale } from "./scale.ts"

type Color = readonly [number, number, number, number]

const paint = (width: number, height: number, color: (x: number, y: number) => Color): Pixels => ({
  width,
  height,
  data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, index) => {
    const pixel = Math.floor(index / 4)
    return color(pixel % width, Math.floor(pixel / width))[index % 4] ?? 0
  }),
})

const cut = ({ width, height, data }: Pixels, rows: number): Strip[] =>
  Array.from({ length: Math.ceil(height / rows) }, (_, index) => {
    const top = index * rows
    const part = Math.min(rows, height - top)
    return { width, height: part, top, data: data.slice(top * width * 4, (top + part) * width * 4) }
  })

const resized = (image: Pixels, width: number, height: number, rows = image.height) =>
  scale(image, cut(image, rows), { width, height })

const colorsOf = ({ data }: Pixels): string[] => [
  ...new Set(
    Array.from({ length: data.length / 4 }, (_, index) =>
      data.slice(index * 4, index * 4 + 4).join(" "),
    ),
  ),
]

describe("scale", () => {
  it("keeps a plain color exactly, smaller or larger", () => {
    const plain = paint(40, 30, () => [200, 100, 7, 255])
    expect(colorsOf(resized(plain, 13, 7))).toEqual(["200 100 7 255"])
    expect(colorsOf(resized(plain, 97, 80))).toEqual(["200 100 7 255"])
  })

  it("gives the same picture however the source is cut into strips", () => {
    const image = paint(50, 61, (x, y) => [x * 5, y * 4, (x * y) % 256, 255 - y])
    const whole = resized(image, 17, 23).data
    expect(resized(image, 17, 23, 1).data).toEqual(whole)
    expect(resized(image, 17, 23, 7).data).toEqual(whole)
  })

  context("when details are finer than the new pixels", () => {
    it("mixes them as the eye would, by their light", () => {
      const stripes = paint(64, 64, (x) => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]))
      const middle = resized(stripes, 8, 8).data[(4 * 8 + 4) * 4] ?? 0
      // Half the light of white is 188. Half its number, 128, would look too dark.
      expect(Math.abs(middle - 188)).toBeLessThan(4)
    })
  })

  context("when part of the picture is transparent", () => {
    it("keeps the invisible color out of the edge", () => {
      const image = paint(32, 32, (x) => (x < 16 ? [255, 0, 0, 255] : [0, 255, 0, 0]))
      const { data } = resized(image, 9, 9)
      expect(Math.max(...data.filter((_, index) => index % 4 === 1))).toBe(0)
      expect(data[3]).toBe(255)
      expect(data[8 * 4 + 3]).toBe(0)
    })
  })

  context("when the picture gets one pixel wide", () => {
    it("still has its color", () => {
      expect(
        colorsOf(
          resized(
            paint(300, 2, () => [9, 9, 9, 255]),
            1,
            1,
          ),
        ),
      ).toEqual(["9 9 9 255"])
    })
  })
})
