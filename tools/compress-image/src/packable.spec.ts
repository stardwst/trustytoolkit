import { join, two } from "@trustytoolkit/image/clean/bytes"
import * as make from "@trustytoolkit/image/clean/fixtures"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import { isPackable } from "./packable.ts"

const { pngChunk } = make

const png = (depth: number, type: number, ...chunks: Uint8Array[]): Uint8Array =>
  join(
    make.pngStart,
    pngChunk("IHDR", new Uint8Array(8), Uint8Array.of(depth, type, 0, 0, 0)),
    ...chunks,
    pngChunk("IEND"),
  )
const seeThrough = (...values: number[]) => pngChunk("tRNS", ...values.map(two))
const list = pngChunk("PLTE", new Uint8Array(12))

describe("a PNG that says something about its colors", () => {
  it("can be packed if that is as usual", () => {
    expect(isPackable(png(8, 6))).toBe(true)
    expect(isPackable(png(8, 2, seeThrough(8, 16, 128)))).toBe(true)
    expect(isPackable(png(2, 0, seeThrough(3)))).toBe(true)
    expect(isPackable(png(8, 2, pngChunk("iCCP", "-".repeat(79), "\0\0")))).toBe(true)
    expect(isPackable(png(2, 3, list))).toBe(true)
    expect(isPackable(png(2, 3, list, pngChunk("tRNS", new Uint8Array(4))))).toBe(true)
  })

  it("can't be if browsers don't agree on it", () => {
    const odd: [string, Uint8Array][] = [
      ["unused bits", png(2, 0, seeThrough(0xff))],
      ["unused bytes", png(8, 2, seeThrough(8, 0x0110, 128))],
      ["a color that is too long", png(8, 2, seeThrough(8, 16, 128, 0))],
      ["two colors", png(8, 2, seeThrough(8, 16, 128, 0), seeThrough(16, 16, 128))],
      ["more than there are", png(2, 3, list, pngChunk("tRNS", new Uint8Array(5)))],
      ["a list that no pixel needs", png(8, 2, list, pngChunk("gAMA", new Uint8Array(4)))],
      ["a profile with a long name", png(8, 2, pngChunk("iCCP", "-".repeat(80), "\0\0"))],
      ["a color with 16 bits", png(16, 0, seeThrough(0x2550))],
    ]
    expect(odd.filter(([, bytes]) => isPackable(bytes)).map(([what]) => what)).toEqual([])
  })
})
