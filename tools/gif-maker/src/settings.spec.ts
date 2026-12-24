import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import {
  initial,
  limitFor,
  lock,
  playsOf,
  shown,
  sizeOf,
  timeOf,
  type,
  type Settings,
} from "./settings.ts"

const photo = { width: 4000, height: 3000 }
const settings = (changed: Partial<Settings> = {}): Settings => ({ ...initial, ...changed })

describe("A time for a picture", () => {
  it("is read in seconds, with a point or a comma and digits of any script", () => {
    expect(["0.5", "0,5", " .5 ", "٠٫٥", "2", "2."].map(timeOf)).toEqual([50, 50, 50, 50, 200, 200])
  })

  it("is what a GIF can hold, and what browsers don't slow down", () => {
    expect(["0.02", "600", "0.125"].map(timeOf)).toEqual([2, 60_000, 13])
    expect(["0.01", "0", "601", "-1", "", "a", "1e2", "."].map(timeOf)).toEqual(
      Array.from({ length: 8 }, () => undefined),
    )
  })
})

describe("How often it runs", () => {
  it("is without an end, or a whole number", () => {
    expect(playsOf(settings({ plays: "x" }))).toBe(0)
    expect(playsOf(settings({ loop: "counted" }))).toBe(3)
    for (const plays of ["0", "1.5", "", "1001"]) {
      expect(playsOf(settings({ loop: "counted", plays }))).toBeUndefined()
    }
  })
})

describe("The size of the GIF", () => {
  context("when nothing was typed", () => {
    it("is that of the first picture, but not huge", () => {
      expect(sizeOf(settings(), photo)).toEqual({ width: 800, height: 600 })
      expect(sizeOf(settings(), { width: 300, height: 500 })).toEqual({ width: 300, height: 500 })
      expect(sizeOf(settings(), { width: 5000, height: 2 })).toEqual({ width: 800, height: 1 })
    })
  })

  context("when a side is typed", () => {
    it("has the other one follow", () => {
      const next = settings({ sides: type(settings(), "height", "300", photo) })
      expect(sizeOf(next, photo)).toEqual({ width: 400, height: 300 })
      expect(shown(next, "width", photo)).toBe("400")
      expect(sizeOf({ ...next, sides: type(next, "width", "40", photo) }, photo)).toEqual({
        width: 40,
        height: 30,
      })
    })

    it("is unknown while the text is no number of pixels", () => {
      for (const width of ["", "0", "4097", "12px"]) {
        expect(sizeOf(settings({ sides: { width } }), photo)).toBeUndefined()
      }
    })
  })

  context("when the sides are independent", () => {
    it("starts with the numbers that were there, and takes any others", () => {
      const free = settings({ ...settings(), ...lock(settings(), false, photo) })
      expect(sizeOf(free, photo)).toEqual({ width: 800, height: 600 })
      const next = { ...free, sides: type(free, "width", "50", photo) }
      expect(sizeOf(next, photo)).toEqual({ width: 50, height: 600 })
      expect(sizeOf({ ...next, ...lock(next, true, photo) }, photo)).toEqual({
        width: 50,
        height: 38,
      })
    })
  })
})

describe("The limit", () => {
  const screen = { width: 1920, height: 1080 }

  it("lets 120 pictures of a full screen through", () => {
    expect(limitFor(screen, screen, 120)).toBeUndefined()
  })

  it("names the largest size of the same shape for more, or for a huge one", () => {
    expect(limitFor(screen, screen, 480)).toEqual({ width: 962, height: 541 })
    const huge = { width: 4096, height: 4096 }
    expect(limitFor(huge, huge, 2)).toEqual({ width: 2880, height: 2880 })
  })

  it("isn't more than a GIF can have on either side", () => {
    const panorama = { width: 6000, height: 1000 }
    const typed = sizeOf(settings({ sides: { height: "1000" } }), panorama)!
    expect(typed).toEqual(panorama)
    expect(limitFor(typed, panorama, 2)).toEqual({ width: 4094, height: 682 })
  })

  it("names a size that can be typed on either side", () => {
    const shapes = [
      [1920, 1080],
      [4000, 3000],
      [5472, 3648],
      [1366, 768],
      [1125, 2436],
      [1179, 2556],
      [1000, 667],
      [500, 500],
      [9000, 700],
      [37, 1000],
    ].flatMap(([width = 1, height = 1]) => [
      { width, height },
      { width: height, height: width },
    ])
    const refused = shapes.flatMap((shape) =>
      [2, 3, 5, 10, 31, 50, 100, 121, 150, 200, 333, 500].flatMap((count) => {
        const sizes = (["width", "height"] as const).map((name) =>
          sizeOf(settings({ sides: { [name]: "4096" } }), shape)!,
        )
        return sizes.flatMap((size) => {
          const limit = limitFor(size, shape, count)
          if (limit === undefined) return []
          return (["width", "height"] as const).filter((name) => {
            const typed = sizeOf(settings({ sides: { [name]: String(limit[name]) } }), shape)!
            return limitFor(typed, shape, count) !== undefined
          })
        })
      }),
    )
    expect(refused).toEqual([])
  })
})
