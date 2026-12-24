import type { Strip } from "@trustytoolkit/image/pixels"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { mainColors, shadesIn } from "./palette.ts"

type Paint = (left: number, top: number) => number | undefined

/** A picture in two parts, as a large one comes. Where there is no color, it is see-through. */
const paint = (width: number, height: number, color: Paint): Strip[] =>
  [0, 1].map((half) => {
    const rows = height / 2
    const data = new Uint8ClampedArray(width * rows * 4)
    for (let index = 0; index < width * rows; index += 1) {
      const value = color(index % width, half * rows + Math.floor(index / width))
      if (value !== undefined)
        data.set([value >> 16, (value >> 8) & 255, value & 255, 255], index * 4)
    }
    return { width, height: rows, top: half * rows, data }
  })

const colorsOf = (width: number, height: number, color: Paint) =>
  mainColors(shadesIn(paint(width, height, color), { width, height }))

const hex = (color: number) => color.toString(16).padStart(6, "0")

describe("the main colors", () => {
  context("when a picture is made of a few flat colors", () => {
    const flag: Paint = (left, top) => {
      if (left < 5 && top < 5) return 0xffd700
      return top < 60 ? 0xffffff : 0xdc143c
    }

    it("gives exactly those, the most common first, and leaves out a mere detail", () => {
      expect(colorsOf(100, 100, flag).map(({ color }) => hex(color))).toEqual(["ffffff", "dc143c"])
      const larger: Paint = (left, top) => (left < 10 && top < 10 ? 0xffd700 : flag(left, top))
      expect(colorsOf(100, 100, larger).map(({ color }) => hex(color))).toEqual([
        "ffffff",
        "dc143c",
        "ffd700",
      ])
    })

    it("says where each one is", () => {
      for (const { color, left, top } of colorsOf(100, 100, flag))
        expect(flag(left, top)).toBe(color)
    })
  })

  context("when a large photo has grain and slow changes", () => {
    const photo: Paint = (left, top) => {
      const grain = (left * 7919 + top * 104_729) % 13
      const sky = 0x60a0e0 + grain * 0x010101
      return top < 500 ? sky : 0x205020 + grain * 0x010101
    }

    it("doesn't list a color twice in slightly different forms", () => {
      const colors = colorsOf(1000, 1000, photo)
      expect(colors).toHaveLength(2)
      for (const { color, left, top } of colors) expect(photo(left, top)).toBe(color)
    })
  })

  context("when a picture has every color", () => {
    it("gives no more than eight", () => {
      const wheel: Paint = (left, top) => (left << 16) | (top << 8) | ((left * 3 + top * 5) & 255)
      const { length } = colorsOf(256, 256, wheel)
      expect(length).toBeGreaterThan(4)
      expect(length).toBeLessThanOrEqual(8)
    })
  })

  context("when some of a picture is see-through", () => {
    it("doesn't count that", () => {
      const colors = colorsOf(50, 50, (left) => (left < 10 ? 0x00655f : undefined))
      expect(colors.map(({ color }) => hex(color))).toEqual(["00655f"])
      expect(colorsOf(50, 50, () => undefined)).toEqual([])
    })
  })
})
