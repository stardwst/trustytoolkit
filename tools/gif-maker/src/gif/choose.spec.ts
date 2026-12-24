import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { choose, survey } from "./choose.ts"
import { diffuse, plain } from "./dither.ts"

const size = { width: 64, height: 64 }
const solid = 0xff000000
const draw = (paint: (x: number, y: number) => number): Uint32Array =>
  Uint32Array.from({ length: 64 * 64 }, (_, at) => (paint(at % 64, at >> 6) | solid) >>> 0)

/** All shades between black and one color, in both directions. */
const shades = (color: number) =>
  draw((x, y) => {
    const part = (shift: number) => Math.round((((color >> shift) & 255) * (x * 2 + y)) / 189)
    return part(0) | (part(8) << 8) | (part(16) << 16)
  })

const surveys = (...pictures: Uint32Array[]) => pictures.map(survey)

describe("The colors for all pictures", () => {
  context("when there are few in all of them together", () => {
    it("are exactly those", () => {
      const colors = choose(
        surveys(
          draw((x) => (x < 9 ? 0x112233 : 0xffffff)),
          draw(() => 0x445566),
        ),
      )
      expect(colors?.toSorted()).toEqual([0x112233, 0x445566, 0xffffff].toSorted())
    })
  })

  context("when all pictures have about the same", () => {
    it("are shared, as nobody can tell", () => {
      const blue = shades(0xf0a030)
      const moved = blue.map((_, at) => blue[(at + 5) % blue.length]!)
      expect(choose(surveys(blue, moved))?.length).toBeLessThanOrEqual(255)
    })
  })

  context("when each picture has many of its own", () => {
    it("aren't shared, as each would look worse", () => {
      const rich = (seed: number) =>
        draw((x, y) => ((x * 4) | ((y * 4) << 8) | (((x + y * seed) % 64) << 18)) & 0xffffff)
      const pictures = [rich(1), rich(3), rich(7), shades(0x00ffff), shades(0xff00ff)]
      expect(choose(surveys(...pictures))).toBeUndefined()
    })
  })

  context("when a picture is see-through", () => {
    it("don't count what isn't there", () => {
      expect(choose(surveys(new Uint32Array(9)))).toEqual([])
    })
  })
})

describe("Mixed dots", () => {
  const gray = draw(() => 0x808080)
  const task = { ...size, pixels: gray, drawn: new Uint8Array(gray.length).fill(1) }
  const colors = [0x000000, 0xffffff]

  it("come out as light as the picture on average, where one color alone doesn't", () => {
    const light = (indices: Uint8Array) =>
      indices.reduce((sum, index) => sum + (index === 2 ? 255 : 0), 0) / indices.length
    expect(light(diffuse(task, colors))).toBeCloseTo(128, -1)
    expect(new Set(plain(task, colors)).size).toBe(1)
  })

  it("leave out what isn't drawn", () => {
    const drawn = task.drawn.map((_, at) => at % 2)
    expect(diffuse({ ...task, drawn }, colors).every((index, at) => index > 0 === at % 2 > 0)).toBe(
      true,
    )
  })
})
