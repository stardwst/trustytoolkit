import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Picture } from "./gif/animate.ts"
import { choose, survey } from "./gif/choose.ts"
import { decode } from "./gif/decode.fixture.ts"
import { guess, make, repeatedIn, sample, type Read } from "./make.ts"

const size = { width: 30, height: 20 }
const solid = 0xff000000

/** A dot that moves over a pattern. */
const picture = (index: number): Picture =>
  Uint32Array.from({ length: 600 }, (_, at) => {
    const [x, y] = [at % 30, Math.floor(at / 30)]
    const isDot = Math.hypot(x - 4 - index, y - 10) < 3
    return ((isDot ? 0x2020ff : ((x * y) % 7) * 0x1f1f1f) | solid) >>> 0
  })
const read = async (index: number) => picture(index)
const repeated = () => false
const order = { size, plays: 0, mixed: false, repeated }
const { signal } = new AbortController()
const seen = async (blob: Blob) => decode(new Uint8Array(await blob.arrayBuffer()))

describe("Making a GIF", () => {
  it("shows all pictures in their order, each for its time", async () => {
    const { gif } = await make({ ...order, times: [10, 20, 30] }, read, () => {}, signal)
    expect(gif.type).toBe("image/gif")
    const { frames, repeats } = await seen(gif)
    expect(repeats).toBe(0)
    expect(frames.map(({ time }) => time)).toEqual([10, 20, 30])
    frames.forEach(({ pixels }, index) => {
      expect(new Uint32Array(pixels.buffer)).toEqual(picture(index))
    })
  })

  it("comes with a still one of the first picture", async () => {
    const { still } = await make({ ...order, times: [10, 20] }, read, () => {}, signal)
    const { frames } = await seen(still)
    expect(frames).toHaveLength(1)
    expect(new Uint32Array(frames[0]!.pixels.buffer)).toEqual(picture(0))
  })

  it("says how far it is, up to the end", async () => {
    const shares: number[] = []
    await make({ ...order, times: [2, 2, 2, 2] }, read, (share) => shares.push(share), signal)
    expect(shares).toEqual(shares.toSorted((one, other) => one - other))
    expect(shares).toHaveLength(8)
    expect(shares.at(-1)).toBe(1)
  })
})

describe("Work that nobody waits for", () => {
  it("ends before the next picture", async () => {
    const control = new AbortController()
    const asked: number[] = []
    const reading = async (index: number) => {
      asked.push(index)
      if (asked.length === 2) control.abort()
      return picture(index)
    }
    const times = [2, 2, 2, 2]
    await expect(make({ ...order, times }, reading, () => {}, control.signal)).rejects.toThrow()
    expect(asked).toEqual([0, 1])
  })
})

describe("A GIF with mixed dots", () => {
  const large = { width: 120, height: 80 }
  /** From one color to another, down the picture. Each has few colors, and all together too many. */
  const gradient = (index: number): Picture =>
    Uint32Array.from({ length: 9600 }, (_, at) => {
      const share = Math.floor(at / 120) / 80
      const red = Math.round(index * 25 * (1 - share) + 40)
      const green = Math.round((255 - index * 20) * share)
      return (red | (green << 8) | (Math.round(200 * share) << 16) | solid) >>> 0
    })

  it("isn't larger and worse at once because its pictures share their colors", async () => {
    const surveys = Array.from({ length: 8 }, (_, index) => survey(gradient(index)))
    expect(choose(surveys)).toMatchObject({ colors: expect.anything(), settled: false })
    const wanted = { ...order, size: large, times: Array(8).fill(5), mixed: true }
    const { gif } = await make(
      wanted,
      async (index) => gradient(index),
      () => {},
      signal,
    )
    const { frames } = await seen(gif)
    frames.forEach(({ pixels }, index) => {
      expect(new Uint32Array(pixels.buffer)).toEqual(gradient(index))
    })
  })
})

describe("Files of pictures", () => {
  const isAgain = repeatedIn([{ size: 5 }, { size: 5 }, { size: 7 }, { size: 5 }, { size: 5 }])

  it("are taken for the same as the one before if they have as many bytes", () => {
    expect([0, 1, 2, 3, 4].map(isAgain)).toEqual([false, true, false, false, true])
  })

  context("when different ones have as many bytes", () => {
    it("still all get into the GIF", async () => {
      const same = repeatedIn(Array.from({ length: 16 }, () => ({ size: 5 })))
      const times = Array(16).fill(5)
      const wrong = { ...order, times, mixed: true, repeated: same }
      const { frames } = await seen((await make(wrong, read, () => {}, signal)).gif)
      frames.forEach(({ pixels }, index) => {
        expect(new Uint32Array(pixels.slice().buffer)).toEqual(picture(index))
      })
      expect(frames).toHaveLength(16)
    })
  })
})

describe("A guess at the size", () => {
  const stack = (count: number) => ({ size, count, repeated })

  context("when there are few pictures", () => {
    it("is exact, with mixed dots too", async () => {
      const times = Array(13).fill(5)
      const { gif } = await make({ ...order, times }, read, () => {}, signal)
      const mixed = await make({ ...order, times, mixed: true }, read, () => {}, signal)
      expect(await guess(stack(13), read, signal)).toEqual({
        plain: gif.size,
        mixed: mixed.gif.size,
        exact: true,
      })
    })
  })

  context("when there are many", () => {
    const next = (index: number) => ((index * 48_271) % 233) / 233
    /** Every pixel is another one, so that it takes a lot of room. */
    const noise = (index: number): Picture =>
      Uint32Array.from({ length: 600 }, (_, at) => {
        return ((Math.floor(next(at + index * 601) * 200) * 0x010101) | solid) >>> 0
      })

    const compare = async (count: number, pictureOf: Read, isAgain: (index: number) => boolean) => {
      const asked = new Set<number>()
      const reading = async (index: number) => {
        asked.add(index)
        return pictureOf(index)
      }
      const known = { ...stack(count), repeated: isAgain }
      const { plain, exact } = await guess(known, reading, signal)
      const times = Array(count).fill(5)
      const { gif } = await make(
        { ...order, times, repeated: isAgain },
        pictureOf,
        () => {},
        signal,
      )
      return { tried: asked.size, exact, off: Math.abs(plain / gif.size - 1) }
    }

    it("tries only some of them, says so, and is close", async () => {
      const { tried, exact, off } = await compare(40, read, repeated)
      expect(tried).toBeLessThanOrEqual(13)
      expect(exact).toBe(false)
      expect(off).toBeLessThan(0.15)
    })

    it("is close if each picture is there twice", async () => {
      const twice = async (index: number) => noise(index >> 1)
      const files = Array.from({ length: 40 }, (_, index) => ({ size: 1000 + (index >> 1) }))
      const { off } = await compare(40, twice, repeatedIn(files))
      expect(off).toBeLessThan(0.15)
    })

    it("is close if every second picture is another kind", async () => {
      const title = Uint32Array.from({ length: 600 }, () => 0xffffffff)
      const slides = async (index: number) => (index % 2 === 1 ? noise(index) : title)
      expect((await compare(41, slides, repeated)).off).toBeLessThan(0.25)
    })

    it("is close if the pictures at both ends are plain", async () => {
      const plain = Uint32Array.from({ length: 600 }, () => 0xff808080)
      const film = async (index: number) => (index < 2 || index > 37 ? plain : noise(index))
      expect((await compare(40, film, repeated)).off).toBeLessThan(0.25)
    })
  })

  it("never asks for a picture that isn't there, and tries fewer large ones", () => {
    const large = { width: 1920, height: 1080 }
    for (let count = 2; count < 60; count += 1) {
      for (const isAgain of [() => false, () => true, (index: number) => index % 2 === 1]) {
        const { tried, telling } = sample({ size: large, count, repeated: isAgain })
        expect(tried).toEqual([...new Set(tried)].toSorted((one, other) => one - other))
        expect(tried[0]).toBe(0)
        expect(tried.length).toBeLessThanOrEqual(7)
        expect(tried.at(-1)).toBeLessThan(count)
        expect([...telling].every((index) => tried.includes(index - 1))).toBe(true)
      }
    }
  })
})
