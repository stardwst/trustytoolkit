import { describe, expect, it } from "@trustytoolkit/utils/test"

import { pngChunk } from "../chunk.ts"
import { isAnimated, mayBeClear } from "./notices.ts"

const latin = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

const png = (colorType: number, ...names: string[]): Uint8Array => {
  const header = Uint8Array.of(0, 0, 0, 1, 0, 0, 0, 1, 8, colorType, 0, 0, 0)
  const parts = names.map((name) => pngChunk(name, new Uint8Array(8)))
  const all = [
    latin("\x89PNG\r\n\x1a\n"),
    pngChunk("IHDR", header),
    ...parts,
    pngChunk("IEND", new Uint8Array()),
  ]
  return Uint8Array.from(all.flatMap((part) => Array.from(part)))
}

const webp = (...names: string[]): Uint8Array => {
  const parts = names.map((name) => `${name}\x02\0\0\0\0\0`).join("")
  return latin(`RIFF${String.fromCharCode(4 + parts.length)}\0\0\0WEBP${parts}`)
}

describe("what a page of a PDF won't show", () => {
  it("knows which images can be see-through", () => {
    expect(mayBeClear(png(6), "png")).toBe(true)
    expect(mayBeClear(png(3, "tRNS"), "png")).toBe(true)
    expect(mayBeClear(png(2), "png")).toBe(false)
    expect(mayBeClear(webp("VP8X", "ALPH", "VP8 "), "webp")).toBe(true)
    expect(mayBeClear(webp("VP8 "), "webp")).toBe(false)
    expect(mayBeClear(latin("\xff\xd8\xff"), "jpeg")).toBe(false)
  })

  it("knows animated ones", () => {
    expect(isAnimated(png(6, "acTL"))).toBe(true)
    expect(isAnimated(webp("VP8X", "ANIM"))).toBe(true)
    expect(isAnimated(png(6))).toBe(false)
  })
})
