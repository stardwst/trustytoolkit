import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Art, Box } from "./art.ts"
import type { Line } from "./lines.ts"
import {
  apply,
  clearOf,
  keepOn,
  lineNear,
  matrixOf,
  move,
  onSheet,
  placeAt,
  placeBy,
  resize,
  sizeOf,
  type Sheet,
} from "./placement.ts"

const sheet: Sheet = { width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800], lines: [] }
const art: Art = { paths: [], box: { left: 10, top: 20, width: 200, height: 50 } }
const box: Box = { left: 100, top: 700, width: 100, height: 25 }

const line = (text: string, more: Partial<Line> = {}): Line => ({
  text,
  left: 50,
  right: 150,
  baseline: 400,
  size: 10,
  ...more,
})

describe("a place on the page", () => {
  it("leads from the drawing's corners to those of the place", () => {
    const matrix = matrixOf(art, box, sheet)
    expect(apply(matrix, [10, 20])).toEqual([100, 100])
    expect(apply(matrix, [210, 70])).toEqual([200, 75])
  })

  it("is right on a page that is turned", () => {
    // Turned by 90 degrees: what people see at the top left is stored at the bottom left.
    const matrix = matrixOf(art, box, { transform: [0, 1, 1, 0, 0, 0] })
    expect(apply(matrix, [10, 20])).toEqual([700, 100])
    expect(apply(matrix, [210, 20])).toEqual([700, 200])
  })

  it("can't be moved off the page", () => {
    expect(move(box, [-500, 500], sheet)).toEqual({ ...box, left: 0, top: 775 })
    expect(keepOn({ ...box, left: 999 }, sheet).left).toBe(500)
  })
})

describe("a box from the PDF", () => {
  it("is where the page is seen to have it", () => {
    // A page of 600 by 800 points that is turned a quarter to the right.
    const turned = { transform: [0, 1, 1, 0, 0, 0] } as const
    expect(onSheet({ left: 60, top: 600, width: 500, height: 100 }, turned)).toEqual({
      left: 600,
      top: 60,
      width: 100,
      height: 500,
    })
  })
})

describe("a new size", () => {
  it("keeps the proportions and the top left corner", () => {
    expect(resize({ ...box, top: 100 }, 200, sheet)).toEqual({
      left: 100,
      top: 100,
      width: 200,
      height: 50,
    })
  })

  it("ends at the edge of the page", () => {
    expect(resize(box, 9999, sheet)).toEqual({ ...box, width: 400, height: 100 })
  })

  it("stays big enough to see", () => {
    const { width, height } = resize(box, 0, sheet)
    expect(Math.max(width, height)).toBeGreaterThanOrEqual(12)
  })

  it("starts as if it were written by hand", () => {
    const { width, height } = sizeOf(art, "signature", sheet)
    expect(width).toBe(180)
    expect(height).toBe(45)
    expect(sizeOf(art, "date", sheet).height).toBeLessThan(20)
  })
})

describe("placing something", () => {
  const size = { width: 100, height: 25 }

  it("centers it on a point", () => {
    expect(placeAt([300, 400], size, sheet)).toEqual({ left: 250, top: 387.5, ...size })
  })

  context("when something is there already", () => {
    it("goes below it", () => {
      const first = placeAt([300, 400], size, sheet)
      const second = clearOf(first, [first], sheet)
      expect(second.top).toBeGreaterThan(first.top + first.height)
      expect(clearOf(first, [first, second], sheet).top).toBeGreaterThan(second.top + second.height)
    })

    it("stays if there is no room below", () => {
      const last = placeAt([300, 800], size, sheet)
      expect(clearOf(last, [last], sheet)).toEqual(last)
    })
  })

  context("when a line of text leaves a blank", () => {
    it("puts it there, standing on the line", () => {
      const placed = placeBy(line("Signed: ____", { blank: 90 }), size, sheet)
      expect(placed).toEqual({ left: 94, top: 375, ...size })
    })
  })

  context("when a line ends with a colon", () => {
    it("puts it after the colon", () => {
      expect(placeBy(line("Signature:"), size, sheet).left).toBe(154)
    })

    it("puts it above if there is no room", () => {
      const placed = placeBy(line("Signature:", { left: 480, right: 590 }), size, sheet)
      expect(placed).toEqual({ left: 480, top: 361, ...size })
    })
  })

  context("when a line is a name below a rule", () => {
    it("puts it above", () => {
      expect(placeBy(line("Tenant"), size, sheet)).toEqual({ left: 50, top: 361, ...size })
    })
  })
})

describe("the text near a place", () => {
  const lines = [
    line("Dear Ann"),
    line("Tenant", { baseline: 740 }),
    line("Page 1", { left: 500, right: 560, baseline: 790 }),
  ]

  it("is the closest line", () => {
    expect(lineNear(box, lines)?.text).toBe("Tenant")
  })

  it("is nothing if all of it is far away", () => {
    expect(lineNear({ ...box, left: 400, top: 200 }, lines)).toBeUndefined()
  })
})
