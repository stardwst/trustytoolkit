import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Picture } from "./gif/animate.ts"
import { decode } from "./gif/decode.fixture.ts"
import { guess, make, sample } from "./make.ts"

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
const order = { size, fitting: "fit", background: undefined, plays: 0, mixed: false } as const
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

describe("A guess at the size", () => {
  context("when there are few pictures", () => {
    it("is exact", async () => {
      const { gif } = await make({ ...order, times: [5, 5, 5, 5] }, read, () => {}, signal)
      expect((await guess(order, 4, read, signal)).plain).toBe(gif.size)
    })
  })

  context("when there are many", () => {
    it("tries only some of them, and is close", async () => {
      const asked = new Set<number>()
      const { plain } = await guess(
        order,
        20,
        async (index) => {
          asked.add(index)
          return picture(index)
        },
        signal,
      )
      const { gif } = await make({ ...order, times: Array(20).fill(5) }, read, () => {}, signal)
      expect(asked.size).toBe(6)
      expect(Math.abs(plain / gif.size - 1)).toBeLessThan(0.15)
    })
  })

  it("never asks for a picture that isn't there", () => {
    for (let count = 2; count < 12; count += 1) {
      const tried = sample(count)
      expect(tried).toEqual([...new Set(tried)].toSorted((one, other) => one - other))
      expect(tried.at(-1)).toBe(count - 1)
    }
  })
})
