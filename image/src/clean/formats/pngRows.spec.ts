import { deflateSync } from "node:zlib"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { colorsIn } from "./pngHidden.ts"
import type { Block } from "./pngRows.ts"

const guess = (filter: number, left: number, above: number, corner: number): number => {
  const near = [left, above, corner].map((value) => Math.abs(left + above - corner - value))
  const closest = [left, above, corner][near.indexOf(Math.min(...near))] ?? 0
  return [0, left, above, (left + above) >> 1, closest][filter] ?? 0
}

/** Rows of colors, each saved in another one of the five ways. */
const save = (blocks: Block[], depth: number, colorAt: (index: number) => number): Uint8Array => {
  const all: number[] = []
  let index = 0
  for (const { across, down } of blocks) {
    if (across === 0) continue
    let above = new Uint8Array(Math.ceil((across * depth) / 8))
    for (let y = 0; y < down; y += 1) {
      const line = new Uint8Array(above.length)
      for (let x = 0; x < across; x += 1) {
        const at = (x * depth) >> 3
        line[at] = (line[at] ?? 0) | (colorAt(index) << (8 - depth - ((x * depth) & 7)))
        index += 1
      }
      const filter = y % 5
      all.push(filter)
      for (const [at, byte] of line.entries()) {
        const by = guess(filter, line[at - 1] ?? 0, above[at] ?? 0, above[at - 1] ?? 0)
        all.push((byte - by) & 255)
      }
      above = line
    }
  }
  return deflateSync(Uint8Array.from(all))
}

const used = async (blocks: Block[], depth: number, colorAt: (index: number) => number) => {
  const data = save(blocks, depth, colorAt)
  const colors = await colorsIn([{ data, layout: { blocks, bits: depth } }], depth, 2 ** depth)
  return [...colors].toSorted((one, other) => one - other)
}

describe("the colors that the pixels of a PNG have", () => {
  it.each([1, 2, 4, 8])("are found with %i bits, however a row is saved", async (depth) => {
    const wanted = [0, 3, 6, 90, 201].filter((color) => color < 2 ** depth)
    const colorAt = (index: number) => wanted[(index * 7 + (index >> 4)) % wanted.length] ?? 0
    expect(await used([{ across: 61, down: 23 }], depth, colorAt)).toEqual(wanted)
  })

  it("are found in each round of an interlaced picture", async () => {
    const blocks = [
      { across: 2, down: 1 },
      { across: 0, down: 1 },
      { across: 3, down: 0 },
      { across: 9, down: 4 },
    ]
    // The last pixel is the only one of its color.
    expect(await used(blocks, 4, (index) => (index === 37 ? 9 : 2))).toEqual([2, 9])
  })
})
