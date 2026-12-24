import { scale } from "@trustytoolkit/image/scale"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { compose, isEnlarged, isOtherShape, pixelOf, place } from "./compose.ts"
import { initial, sizeOf } from "./settings.ts"

const wide = { width: 400, height: 200 }
const square = { width: 100, height: 100 }

describe("A picture's place in the GIF", () => {
  context("when the whole picture has to show", () => {
    it("is in the middle, with space beside it", () => {
      expect(place(wide, square, "fit")).toEqual({
        from: { left: 0, top: 0, width: 400, height: 200 },
        to: { left: 0, top: 25, width: 100, height: 50 },
      })
    })
  })

  context("when it has to fill the GIF", () => {
    it("is all of it, with edges cut off", () => {
      expect(place(wide, square, "fill")).toEqual({
        from: { left: 100, top: 0, width: 200, height: 200 },
        to: { left: 0, top: 0, width: 100, height: 100 },
      })
    })
  })

  context("when the picture is extremely long", () => {
    it("is still at least a pixel wide", () => {
      const long = { width: 1, height: 4000 }
      expect(place(long, square, "fit").to).toMatchObject({ width: 1, height: 100 })
      expect(place(long, square, "fill").from).toMatchObject({ width: 1, height: 1 })
    })
  })

  it("never has the picture stretched by more than rounding does", () => {
    const gif = { width: 320, height: 213 }
    const sides = [1, 37, 99, 640, 1081]
    for (const picture of sides.flatMap((width) => sides.map((height) => ({ width, height })))) {
      const shares = [gif.width / picture.width, gif.height / picture.height]
      for (const [fitting, share] of [
        ["fit", Math.min(...shares)],
        ["fill", Math.max(...shares)],
      ] as const) {
        const { from, to } = place(picture, gif, fitting)
        const rounding = Math.max(1, share)
        expect(Math.abs(to.width - from.width * share)).toBeLessThanOrEqual(rounding)
        expect(Math.abs(to.height - from.height * share)).toBeLessThanOrEqual(rounding)
      }
    }
  })

  it("is all of the GIF for every picture that gives it its shape", () => {
    const gaps: string[] = []
    for (let long = 100; long <= 8000; long += 61) {
      for (let short = Math.ceil(long / 4); short <= long; short += 43) {
        for (const picture of [
          { width: long, height: short },
          { width: short, height: long },
        ]) {
          for (const side of [undefined, "333", "801"]) {
            const gif = sizeOf({ ...initial, sides: side ? { width: side } : {} }, picture)!
            const { from, to } = place(picture, gif, "fit")
            const isFull = to.width === gif.width && to.height === gif.height
            // What is cut off instead is less than a pixel of the GIF's short side.
            const cut = Math.max(1 - from.width / picture.width, 1 - from.height / picture.height)
            const pixel = 1 / Math.min(gif.width, gif.height, short)
            if (!isFull || cut > pixel) gaps.push(`${picture.width} × ${picture.height}`)
          }
        }
      }
    }
    expect(gaps).toEqual([])
  })

  it("tells whether the shapes differ, and whether the picture gets larger", () => {
    expect(isOtherShape(wide, square)).toBe(true)
    expect(isOtherShape({ width: 4032, height: 3024 }, { width: 800, height: 600 })).toBe(false)
    expect(isOtherShape({ width: 1001, height: 667 }, { width: 800, height: 533 })).toBe(false)
    expect(isEnlarged(place(wide, square, "fit"))).toBe(false)
    expect(isEnlarged(place(square, wide, "fit"))).toBe(true)
  })
})

describe("A picture as a part of the GIF", () => {
  const pixels = {
    width: 4,
    height: 1,
    data: Uint8ClampedArray.of(200, 100, 0, 255, 200, 100, 0, 128, 200, 100, 0, 127, 9, 9, 9, 0),
  }
  const gif = { width: 6, height: 1 }
  const own = pixelOf("#c86400")

  context("when there is no background", () => {
    it("has pixels that are solid or not there, and nothing beside it", () => {
      const picture = compose(pixels, { left: 1, top: 0 }, gif, undefined)
      expect([...picture]).toEqual([0, own, own, 0, 0, 0])
    })
  })

  context("when there is a background", () => {
    it("lets it show through, and has it on either side", () => {
      const picture = compose(pixels, { left: 1, top: 0 }, gif, "#0000ff")
      const blue = pixelOf("#0000ff")
      expect([...picture]).toEqual([blue, own, pixelOf("#64327f"), pixelOf("#643280"), blue, blue])
    })
  })

  context("when it keeps its size", () => {
    it("has exactly the colors it had", () => {
      const all = Uint8ClampedArray.from({ length: 256 * 4 }, (_, at) =>
        at % 4 === 3 ? 255 : at >> 2,
      )
      const source = { width: 256, height: 1, data: all }
      expect(scale(source, [{ ...source, top: 0 }], { width: 256, height: 1 }).data).toEqual(all)
    })
  })
})
