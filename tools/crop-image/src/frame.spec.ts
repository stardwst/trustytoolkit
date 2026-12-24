import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { begin, fit, move, pull, rangeOf, set, stepOf, type Area, type Handle } from "./frame.ts"

const picture = { width: 400, height: 300 }
const area: Area = { left: 100, top: 50, width: 200, height: 100 }
const square = { width: 1, height: 1 }
const wide = { width: 16, height: 9 }

const right: Handle = { x: 1, y: 0 }
const top: Handle = { x: 0, y: -1 }
const corner: Handle = { x: -1, y: -1 }

describe("the frame", () => {
  context("when a picture is opened", () => {
    it("starts a little inside of it", () => {
      expect(begin(picture)).toEqual({ left: 40, top: 30, width: 320, height: 240 })
    })

    it("covers a picture that is too small for that", () => {
      expect(begin({ width: 3, height: 1 })).toEqual({ left: 0, top: 0, width: 3, height: 1 })
    })
  })

  context("when it is moved", () => {
    it("keeps its size, and stops at the edges of the picture", () => {
      expect(move(area, { x: 30, y: -10 }, picture)).toEqual({ ...area, left: 130, top: 40 })
      expect(move(area, { x: 900, y: -900 }, picture)).toEqual({ ...area, left: 200, top: 0 })
    })
  })

  context("when an edge or a corner is pulled", () => {
    it("moves only that, and leaves the opposite one where it was", () => {
      expect(pull(area, right, { x: 25, y: 99 }, picture)).toEqual({ ...area, width: 225 })
      expect(pull(area, top, { x: 99, y: -20 }, picture)).toEqual({ ...area, top: 30, height: 120 })
      expect(pull(area, corner, { x: 10, y: 20 }, picture)).toEqual({
        left: 110,
        top: 70,
        width: 190,
        height: 80,
      })
    })

    it("stops at the edge of the picture, and before nothing is left", () => {
      expect(pull(area, right, { x: 900, y: 0 }, picture)).toEqual({ ...area, width: 300 })
      expect(pull(area, right, { x: -900, y: 0 }, picture)).toEqual({ ...area, width: 1 })
      expect(pull(area, corner, { x: 900, y: 900 }, picture)).toEqual({
        left: 299,
        top: 149,
        width: 1,
        height: 1,
      })
    })
  })

  context("when it has fixed proportions", () => {
    const start: Area = { left: 100, top: 50, width: 160, height: 90 }

    it("lets the other side follow", () => {
      expect(pull(start, right, { x: 80, y: 0 }, picture, wide)).toEqual({
        ...start,
        width: 240,
        height: 135,
      })
      expect(pull(start, top, { x: 0, y: -45 }, picture, wide)).toEqual({
        ...start,
        top: 5,
        width: 240,
        height: 135,
      })
    })

    it("follows the pointer with the side that went further at a corner", () => {
      expect(pull(start, corner, { x: -1, y: -45 }, picture, wide)).toEqual({
        left: 20,
        top: 5,
        width: 240,
        height: 135,
      })
    })

    it("moves away from an edge that is in the way of the side that follows", () => {
      const low = { left: 0, top: 200, width: 100, height: 100 }
      expect(pull(low, right, { x: 50, y: 0 }, picture, square)).toEqual({
        left: 0,
        top: 150,
        width: 150,
        height: 150,
      })
    })

    it("never leaves the picture or its proportions, wherever it is pulled", () => {
      const handles = ([-1, 0, 1] as const).flatMap((x) =>
        ([-1, 0, 1] as const).map((y) => ({ x, y })),
      )
      for (const { x, y } of handles.filter((handle) => handle.x !== 0 || handle.y !== 0)) {
        for (const by of [-999, -120, -7, 0, 7, 120, 999]) {
          for (const proportions of [square, wide, { width: 9, height: 16 }]) {
            const next = pull(start, { x, y }, { x: by, y: by / 2 }, picture, proportions)
            expect(next.left).toBeGreaterThanOrEqual(0)
            expect(next.top).toBeGreaterThanOrEqual(0)
            expect(next.left + next.width).toBeLessThanOrEqual(picture.width)
            expect(next.top + next.height).toBeLessThanOrEqual(picture.height)
            const exact = (next.width * proportions.height) / proportions.width
            expect(Math.abs(exact - next.height)).toBeLessThanOrEqual(1)
          }
        }
      }
    })
  })

  context("when proportions are chosen", () => {
    it("becomes as large as they allow, around the same middle", () => {
      expect(fit({ left: 200, top: 100, width: 40, height: 40 }, picture, square)).toEqual({
        left: 70,
        top: 0,
        width: 300,
        height: 300,
      })
      expect(fit(area, picture, wide)).toEqual({ left: 0, top: 0, width: 400, height: 225 })
    })
  })

  context("when a number is typed", () => {
    it("takes it exactly, and lets the others give way", () => {
      expect(set(area, "left", 350, picture)).toEqual({ ...area, left: 350, width: 50 })
      expect(set(area, "width", 390, picture)).toEqual({ ...area, left: 10, width: 390 })
      expect(set(area, "top", 60, picture)).toEqual({ ...area, top: 60 })
    })

    it("keeps the proportions", () => {
      const start = { left: 0, top: 0, width: 300, height: 300 }
      expect(set(start, "left", 200, picture, square)).toEqual({
        left: 200,
        top: 0,
        width: 200,
        height: 200,
      })
      expect(set(start, "height", 90, picture, wide)).toEqual({
        left: 0,
        top: 0,
        width: 160,
        height: 90,
      })
    })

    it("allows what fits the picture with the proportions", () => {
      expect(rangeOf("width", picture)).toEqual({ least: 1, most: 400 })
      expect(rangeOf("width", picture, square)).toEqual({ least: 1, most: 300 })
      expect(rangeOf("height", picture, wide)).toEqual({ least: 1, most: 225 })
      expect(rangeOf("left", picture, square)).toEqual({ least: 0, most: 399 })
    })
  })

  context("when a key is pressed", () => {
    const press = { key: "ArrowUp", shiftKey: false, ctrlKey: false, metaKey: false, altKey: false }

    it("moves by one pixel on the screen, and ten with Shift", () => {
      expect(stepOf(press, 0.2)).toEqual({ x: 0, y: -1 })
      expect(stepOf(press, 11.6)).toEqual({ x: 0, y: -12 })
      expect(stepOf({ ...press, key: "ArrowRight", shiftKey: true }, 2)).toEqual({ x: 20, y: 0 })
    })

    it("goes up by a tenth with Page Up where that is asked for", () => {
      expect(stepOf({ ...press, key: "PageUp" }, 1, 300)).toEqual({ x: 0, y: -30 })
      expect(stepOf({ ...press, key: "PageDown" }, 1, 4)).toEqual({ x: 0, y: 1 })
      expect(stepOf({ ...press, key: "PageUp" }, 1)).toBeUndefined()
    })

    it("leaves the browser's own shortcuts alone", () => {
      expect(stepOf({ ...press, altKey: true }, 1)).toBeUndefined()
      expect(stepOf({ ...press, key: "Tab" }, 1)).toBeUndefined()
    })
  })
})
