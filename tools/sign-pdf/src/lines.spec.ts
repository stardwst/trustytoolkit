import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { linesOf, nameOf, type Piece } from "./lines.ts"
import type { Matrix } from "./placement.ts"

/** An upright page, 200 points high. */
const upright: Matrix = [1, 0, 0, -1, 0, 200]

const piece = (text: string, x: number, y: number, width: number): Piece => ({
  text,
  transform: [10, 0, 0, 10, x, y],
  width,
})

describe("lines of text", () => {
  it("are measured from the top left of the page", () => {
    expect(linesOf([piece("Name", 20, 50, 30)], upright)).toEqual([
      { text: "Name", left: 20, right: 50, baseline: 150, size: 10 },
    ])
  })

  it("are put together from pieces, with the spaces between them", () => {
    const lines = linesOf(
      [piece("Sig", 20, 50, 15), piece("ned", 35, 50, 15), piece("by", 55, 50, 10)],
      upright,
    )
    expect(lines.map(({ text }) => text)).toEqual(["Signed by"])
  })

  it("stay apart when they are side by side", () => {
    const lines = linesOf([piece("Landlord", 20, 50, 40), piece("Tenant", 120, 50, 40)], upright)
    expect(lines.map(({ text }) => text)).toEqual(["Landlord", "Tenant"])
  })

  it("know where a blank starts", () => {
    const [line] = linesOf([piece("Name:_____", 20, 50, 100)], upright)
    expect(line?.blank).toBe(70)
  })

  it("have a name without the blank", () => {
    const [line] = linesOf([piece("Signed: ________ (tenant)", 20, 50, 100)], upright)
    expect(line && nameOf(line)).toBe("Signed: (tenant)")
  })

  context("when the page is turned", () => {
    it("are where people see them", () => {
      // A page that is stored sideways, with text that is upright once the page is turned.
      const turned: Matrix = [0, 1, 1, 0, 0, 0]
      const sideways: Piece = { text: "Name", transform: [0, 10, -10, 0, 60, 20], width: 30 }
      expect(linesOf([sideways], turned)).toEqual([
        { text: "Name", left: 20, right: 50, baseline: 60, size: 10 },
      ])
    })
  })

  context("when text runs up the side of the page", () => {
    it("leaves it out", () => {
      const side: Piece = { text: "Draft", transform: [0, 10, -10, 0, 10, 20], width: 30 }
      expect(linesOf([side], upright)).toEqual([])
    })
  })
})
