import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { decode, joined } from "./decode.fixture.ts"
import { frame, head, tail } from "./write.ts"

/** Writes a list of indices, counted from 0, as a GIF of one row, and reads it back. */
const passed = (values: number[]): number[] => {
  const size = { width: values.length, height: 1 }
  const colors = Array.from({ length: Math.max(...values) + 1 }, (_, value) => value)
  const indices = Uint8Array.from(values, (value) => value + 1)
  const picture = { ...size, left: 0, top: 0, colors, shared: 0, time: 2, cleared: false }
  const parts = [head(size, [], 1), frame(picture, indices), tail]
  return [...(decode(joined(parts)).frames[0]?.pixels ?? [])].filter((_, at) => at % 4 === 0)
}

describe("Packed pixels", () => {
  context("when the number of codes passes each power of two", () => {
    it("come back as they were, for every length around it", () => {
      for (let length = 1; length < 1200; length += length < 300 ? 1 : 37) {
        const values = Array.from({ length }, (_, at) => (at * at * 7 + (at >> 3)) % 5)
        expect(passed(values)).toEqual(values)
      }
    })
  })

  context("when there are more or fewer colors", () => {
    it("come back as they were, whichever code is the last one", () => {
      for (const count of [2, 3, 4, 7, 8, 16, 40, 200]) {
        for (let length = 1; length < 280; length += 1) {
          const values = Array.from({ length }, (_, at) => (at * at * 13 + (at >> 2)) % count)
          expect(passed(values)).toEqual(values)
        }
      }
    })
  })

  context("when all of the 4096 codes are used up", () => {
    it("come back as they were, wherever they end", () => {
      const all = Array.from({ length: 4200 }, (_, at) => (at * at * 31 + (at >> 4) * 17) % 251)
      for (let length = 3830; length < 3850; length += 1) {
        expect(passed(all.slice(0, length))).toEqual(all.slice(0, length))
      }
      expect(passed(all)).toEqual(all)
    })
  })

  context("when there is one color only", () => {
    it("come back as they were", () => {
      const values = Array.from({ length: 30_000 }, () => 9)
      expect(passed(values)).toEqual(values)
    })
  })
})
