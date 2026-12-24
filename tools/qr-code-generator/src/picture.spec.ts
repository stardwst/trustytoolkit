import { describe, expect, it } from "@trustytoolkit/utils/test"

import { outline, toSvg } from "./picture.ts"

const squares = Uint8Array.from([1, 1, 0, 0, 0, 0, 1, 0, 1])

describe("outline", () => {
  it("draws each run of dark squares, inside the margin", () => {
    expect(outline({ size: 3, squares })).toBe("M4 4h2v1h-2zM4 6h1v1h-1zM6 6h1v1h-1z")
  })
})

describe("toSvg", () => {
  it("is about as large as asked, in whole pixels for each square, and white behind them", () => {
    const svg = toSvg({ size: 3, squares }, 512)
    expect(svg).toContain('width="506" height="506" viewBox="0 0 11 11"')
    expect(svg).toContain('<path fill="#fff" d="M0 0h11v11H0z"/>')
  })
})
