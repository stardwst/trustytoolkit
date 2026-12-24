import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { numberIn, pixelAt, step } from "./point.ts"

const picture = { width: 400, height: 200 }

describe("pixelAt", () => {
  it("gives the pixel that a place is in", () => {
    expect(pixelAt({ left: 10.9, top: 0.2 }, picture)).toEqual({ left: 10, top: 0 })
  })

  it("stays in the picture", () => {
    expect(pixelAt({ left: -5, top: 200 }, picture)).toEqual({ left: 0, top: 199 })
    expect(pixelAt({ left: 400, top: -0.1 }, picture)).toEqual({ left: 399, top: 0 })
  })
})

describe("step", () => {
  const press = (key: string, shiftKey = false) =>
    step({ left: 100, top: 100 }, { key, shiftKey }, picture)

  it("goes one pixel the way the arrow points", () => {
    expect(press("ArrowLeft")).toEqual({ left: 99, top: 100 })
    expect(press("ArrowRight")).toEqual({ left: 101, top: 100 })
    expect(press("ArrowUp")).toEqual({ left: 100, top: 99 })
    expect(press("ArrowDown")).toEqual({ left: 100, top: 101 })
  })

  it("goes further with Shift", () => {
    expect(press("ArrowDown", true)).toEqual({ left: 100, top: 120 })
  })

  it("has no use for other keys, or for arrows that the browser needs", () => {
    expect(press("Enter")).toBeUndefined()
    for (const held of ["altKey", "ctrlKey", "metaKey"])
      expect(
        step({ left: 100, top: 100 }, { key: "ArrowLeft", [held]: true }, picture),
      ).toBeUndefined()
  })
})

describe("numberIn", () => {
  it("takes the number of a pixel", () => {
    expect(numberIn(" 0 ", 400)).toBe(0)
    expect(numberIn("399", 400)).toBe(399)
    expect(numberIn("٣٩٩", 400)).toBe(399)
  })

  context("when there is no such pixel", () => {
    it("takes nothing", () => {
      for (const text of ["", "400", "-1", "1.5", "left"])
        expect(numberIn(text, 400)).toBeUndefined()
    })
  })
})
