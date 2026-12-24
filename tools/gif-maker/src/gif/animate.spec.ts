import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { animate, type Picture } from "./animate.ts"
import { choose, survey } from "./choose.ts"
import { decode, joined, type Seen } from "./decode.fixture.ts"
import { toLab } from "./lab.ts"

const width = 40
const height = 30
const solid = 0xff000000

const draw = (paint: (x: number, y: number) => number | undefined): Picture =>
  Uint32Array.from({ length: width * height }, (_, at) => {
    const color = paint(at % width, Math.floor(at / width))
    return color === undefined ? 0 : (color | solid) >>> 0
  })

/** The same numbers in every run, without any pattern. */
const random = (seed: number) => {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}
const noise = (seed: number): Picture => {
  const next = random(seed)
  return draw(() => Math.floor(next() * 0xffffff))
}

type Options = { times?: number[]; plays?: number; mixed?: boolean; shared?: boolean }

const make = (
  pictures: Picture[],
  { times = [], plays = 0, mixed = false, shared = true }: Options = {},
): Uint8Array => {
  const colors = shared ? choose(pictures.map(survey)).colors : undefined
  const animation = animate({ width, height, colors, mixed })
  pictures.forEach((picture, index) => animation.add(picture, times[index] ?? 50))
  return joined(animation.done(plays))
}

const pixelsOf = (picture: Picture): number[] =>
  [...picture].flatMap((pixel) =>
    pixel === 0 ? [0, 0, 0, 0] : [pixel & 255, (pixel >> 8) & 255, (pixel >> 16) & 255, 255],
  )

const expectSame = (seen: Seen, pictures: Picture[]) => {
  expect(seen.frames).toHaveLength(pictures.length)
  pictures.forEach((picture, index) => {
    expect([...seen.frames[index]!.pixels]).toEqual(pixelsOf(picture))
  })
}

const ball = (left: number) =>
  draw((x, y) => (Math.hypot(x - left, y - 15) < 6 ? 0x2040c0 : 0xf0f0f0))

describe("A GIF", () => {
  context("when its pictures have few colors", () => {
    const pictures = [ball(8), ball(14), ball(14), ball(30)]
    const seen = decode(make(pictures, { times: [2, 50, 300, 60_000] }))

    it("shows every pixel as it was", () => expectSame(seen, pictures))

    it("shows each picture for its time", () => {
      expect(seen.frames.map(({ time }) => time)).toEqual([2, 50, 300, 60_000])
    })

    it("stores only the part that changes", () => {
      expect(seen.frames[0]!.stored).toMatchObject({ left: 0, top: 0, width, height })
      expect(seen.frames[1]!.stored).toMatchObject({ left: 3, top: 10, width: 17, height: 11 })
    })

    it("keeps a picture that is the same as the last one, for its time", () => {
      expect(seen.frames[2]!.stored).toMatchObject({ width: 1, height: 1 })
    })

    it("has one set of colors for all", () => {
      expect(seen.frames.every(({ stored }) => !stored.own)).toBe(true)
    })

    it("holds nothing but pictures, times and the loop", () => {
      expect(seen.extensions).toEqual([0xff, 0xf9, 0xf9, 0xf9, 0xf9])
    })
  })

  context("when it is said how often it runs", () => {
    const repeats = (plays: number) => decode(make([ball(8), ball(20)], { plays })).repeats

    it("starts over without an end for 0, and one time less than it runs otherwise", () => {
      expect(repeats(0)).toBe(0)
      expect(repeats(2)).toBe(1)
      expect(repeats(1000)).toBe(999)
    })

    it("doesn't start over if it runs once", () => expect(repeats(1)).toBeUndefined())
  })

  context("when parts become see-through again", () => {
    const hole = (left: number) =>
      draw((x, y) => (Math.hypot(x - left, y - 9) < 7 ? 0x30a050 : undefined))
    const empty = draw(() => undefined)
    const pictures = [hole(10), hole(25), empty, empty, hole(10), noise(3), hole(30), ball(9)]

    it("shows nothing of the pictures before", () => {
      expectSame(decode(make([hole(10), hole(25), empty, empty, hole(10)])), [
        hole(10),
        hole(25),
        empty,
        empty,
        hole(10),
      ])
    })

    it("is see-through in the same places with many colors", () => {
      for (const mixed of [false, true]) {
        const { frames } = decode(make(pictures, { mixed }))
        frames.forEach(({ pixels }, index) => {
          const holes = [...pictures[index]!].map((pixel) => (pixel === 0 ? 0 : 255))
          expect(Array.from(holes, (_, at) => pixels[at * 4 + 3])).toEqual(holes)
        })
      }
    })
  })

  context("when what stays the same has to be drawn again around a hole", () => {
    const still = noise(21)
    const next = random(22)
    // The middle changes, and a hole moves through it.
    const pictures = [6, 14, 22, 30].map((left) =>
      still.map((pixel, at) => {
        const [x, y] = [at % width, Math.floor(at / width)]
        if (Math.hypot(x - left, y - 15) < 4) return 0
        return Math.hypot(x - 20, y - 15) < 9
          ? (Math.floor(next() * 0xffffff) | solid) >>> 0
          : pixel
      }),
    )

    it("keeps every such pixel in its color, with dots and without", () => {
      for (const mixed of [false, true]) {
        const frames = decode(make(pictures, { mixed })).frames.map(
          ({ pixels }) => new Uint32Array(pixels.buffer),
        )
        const flickering = pictures
          .slice(1)
          .map(
            (picture, index) =>
              picture.filter(
                (pixel, at) =>
                  pixel === pictures[index]![at] && frames[index]![at] !== frames[index + 1]![at],
              ).length,
          )
        expect(flickering).toEqual([0, 0, 0])
      }
    })
  })

  context("when a picture has more colors than there is room for", () => {
    const pictures = [noise(1), noise(2), draw((x, y) => (x * 6) | ((y * 8) << 8))]

    it("has at most 255 colors, and gives each pixel the closest of them", () => {
      const { frames } = decode(make(pictures, { shared: false }))
      frames.forEach(({ pixels, stored }, index) => {
        expect(stored.own).toBe(true)
        const colors = new Set<number>()
        for (let at = 0; at < pixels.length; at += 4) {
          colors.add(pixels[at]! | (pixels[at + 1]! << 8) | (pixels[at + 2]! << 16))
        }
        expect(colors.size).toBeGreaterThan(200)
        expect(colors.size).toBeLessThanOrEqual(255)
        const wanted = pixelsOf(pictures[index]!)
        const off = wanted.reduce((sum, value, at) => sum + Math.abs(value - pixels[at]!), 0)
        expect(off / width / height).toBeLessThan(75)
      })
    })

    it("leaves pixels alone that stay the same, so that nothing flickers", () => {
      const still = noise(5)
      const moved = still.map((pixel, at) => (at % width < 5 ? solid : pixel))
      const [first, second] = decode(make([still, moved], { shared: false })).frames
      expect(second!.stored).toMatchObject({ left: 0, width: 5 })
      const right = (pixels: Uint8Array) => [...pixels].filter((_, at) => (at >> 2) % width >= 5)
      expect(right(second!.pixels)).toEqual(right(first!.pixels))
    })
  })

  context("when the colors for all pictures are known", () => {
    const colors = [0x000000, 0xffffff, 0x3030d0, 0xd08030, 0x40b040, 0x808080, 0x20c0f0]
    const labs = new Float32Array(colors.length * 3)
    colors.forEach((color, index) => toLab(color, labs, index * 3))

    /** Compares with all of them, without any shortcut. */
    const closest = (pixel: number): number => {
      const lab = new Float32Array(3)
      toLab(pixel & 0xffffff, lab, 0)
      const distances = colors.map((_, index) =>
        Math.hypot(...lab.map((value, part) => value - labs[index * 3 + part]!)),
      )
      return (colors[distances.indexOf(Math.min(...distances))]! | solid) >>> 0
    }

    it("shows each pixel in exactly the one that looks most like it", () => {
      const pictures = [noise(11), noise(12), noise(13).map((pixel, at) => (at % 3 ? pixel : 0))]
      const animation = animate({ width, height, colors, mixed: false })
      for (const picture of pictures) animation.add(picture, 5)
      const seen = decode(joined(animation.done(0)))
      expectSame(
        seen,
        pictures.map((picture) => picture.map((pixel) => (pixel === 0 ? 0 : closest(pixel)))),
      )
    })
  })

  context("when far corners change in a picture full of detail", () => {
    it("stores that in a fraction of the whole", () => {
      const still = noise(9)
      const moved = still.map((pixel, at) => (at === 0 || at === still.length - 1 ? solid : pixel))
      const one = make([still], { shared: false }).length
      expect(make([still, moved], { shared: false }).length - one).toBeLessThan(200)
    })
  })

  context("when it needs all codes there are, many times over", () => {
    it("can still be read", () => {
      const next = random(4)
      const pictures = Array.from({ length: 6 }, () =>
        draw(() => Math.floor(next() * 200) * 0x010101),
      )
      expectSame(decode(make(pictures)), pictures)
    })
  })
})
