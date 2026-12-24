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

  context("when two areas have colors that are close", () => {
    const halves = (one: number, other: number) =>
      colorsOf(200, 100, (left) => (left < 100 ? one : other)).map(({ color }) => hex(color))

    it("lists both, as long as people can tell them apart", () => {
      expect(halves(0x2563eb, 0x4f46e5)).toEqual(["2563eb", "4f46e5"])
      expect(halves(0xffffff, 0xe5e5e5)).toEqual(["ffffff", "e5e5e5"])
      expect(halves(0xffa500, 0xffc107)).toEqual(["ffa500", "ffc107"])
      expect(halves(0x22c55e, 0x4ade80)).toEqual(["22c55e", "4ade80"])
      expect(halves(0xff0000, 0xff4500)).toEqual(["ff0000", "ff4500"])
      const cards = [0xfde2e2, 0xe0f2fe, 0xffffff]
      const thirds = colorsOf(300, 100, (left) => cards[Math.floor(left / 100)])
      expect(thirds.map(({ color }) => color)).toEqual(cards)
    })

    it("lists one if they can't", () => {
      expect(halves(0x000080, 0x00008b)).toHaveLength(1)
      // Next to black, a step is hard to see as well.
      expect(halves(0x000000, 0x010101)).toHaveLength(1)
    })
  })

  context("when there are more than eight", () => {
    it("joins those that are closest, so that a rare one still has its place", () => {
      const greys = Array.from({ length: 10 }, (_, index) => 0x101010 * (index + 4))
      const colors = colorsOf(1100, 100, (left) => {
        if (left >= 1000) return 0xc8102e
        return greys[Math.floor(left / 100)]
      })
      expect(colors).toHaveLength(8)
      expect(colors.map(({ color }) => hex(color))).toContain("c8102e")
    })
  })

  context("when a logo has soft edges", () => {
    it("leaves out the tints between its colors", () => {
      // Thin slanted lines, like small letters: hardly a pixel of them is all red.
      const logo: Paint = (left, top) => {
        const place = (left + top * 0.37) % 23
        const red = Math.min(1, Math.max(0, 2.2 - Math.abs(place - 11)))
        const part = (from: number, to: number) => Math.round(from + (to - from) * red)
        return (part(255, 200) << 16) | (part(255, 16) << 8) | part(255, 46)
      }
      expect(colorsOf(800, 300, logo).map(({ color }) => hex(color))).toEqual(["ffffff", "c8102e"])
    })
  })

  context("when a pattern has the same rhythm as the pixels that are looked at", () => {
    it("still finds each color", () => {
      const [red, blue] = [0xd02020, 0x2020d0]
      const board: Paint = (left, top) => (((left >> 1) + (top >> 1)) % 2 ? red : blue)
      expect(colorsOf(1200, 800, board)).toHaveLength(2)
      expect(colorsOf(1200, 800, (left) => (left % 4 ? blue : red))).toHaveLength(2)
      expect(colorsOf(1200, 800, (_, top) => (top % 4 ? blue : red))).toHaveLength(2)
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
