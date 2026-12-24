import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { colorIn, span, type Opened, type Patch } from "./jobs.ts"
import { initial, isUnclear, reduce, type Action, type State } from "./state.ts"

const file = new File(["photo"], "photo.jpg")
const other = new File(["logo"], "logo.png")

const patch = (left: number, top: number): Patch => {
  const data = new Uint8ClampedArray(span * span * 4)
  data.set([1, 2, 3, 255], 60 * 4)
  return { left, top, data }
}

const picture: Opened = {
  width: 400,
  height: 200,
  // Node.js has no pictures, and nothing here looks at it.
  preview: {} as ImageBitmap,
  colors: [],
  patch: patch(30, 20),
  adjusted: false,
}

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)

const picked: Action = { type: "picked", file }
const opened: Action = { type: "opened", file, answer: picture }
const type = (side: "left" | "top", text: string): Action => ({
  type: "typed",
  draft: { side, text },
})

describe("the state", () => {
  context("when an image has been opened", () => {
    it("begins where the worker looked first", () => {
      const state = after(picked, opened)
      expect(state.point).toEqual({ left: 30, top: 20 })
      expect(state.patch && colorIn(state.patch)).toEqual({ red: 1, green: 2, blue: 3, alpha: 255 })
    })
  })

  context("when an image can't be used", () => {
    it("takes it away and says why", () => {
      const state = after(picked, { type: "opened", file, answer: { problem: "animated" } })
      expect(state).toEqual({ ...initial, refusal: { file: "photo.jpg", problem: "animated" } })
    })
  })

  context("when a file is turned away for its name", () => {
    it("keeps the image, and knows a HEIC photo", () => {
      const photo = new File(["photo"], "IMG_1.HEIC")
      const state = after(picked, opened, { type: "rejected", file: photo })
      expect(state).toMatchObject({ file, picture, heic: true })
    })
  })

  context("when another image was picked in the meantime", () => {
    it("passes over what is said about the first", () => {
      const state = after(picked, { type: "picked", file: other })
      expect(reduce(state, opened)).toBe(state)
      expect(reduce(state, { type: "stalled", file })).toBe(state)
      expect(reduce(state, { type: "seen", file, patch: patch(1, 1) })).toBe(state)
    })
  })

  context("when a person types where to look", () => {
    it("goes there with each number that is a pixel", () => {
      const state = after(picked, opened, type("left", "399"))
      expect(state.point).toEqual({ left: 399, top: 20 })
      expect(isUnclear(state)).toBe(false)
      expect(state.aloud).toBe("typed")
      expect(reduce(state, { type: "left" }).draft).toBeUndefined()
    })

    it("stays, and keeps the text, when there is no such pixel", () => {
      const state = after(picked, opened, type("top", "200"))
      expect(state.point).toEqual({ left: 30, top: 20 })
      expect(isUnclear(state)).toBe(true)
      expect(state.aloud).toBeUndefined()
      expect(reduce(state, { type: "left" }).draft?.text).toBe("200")
    })

    it("forgets the text once the point is moved in another way", () => {
      const move: Action = { type: "moved", point: { left: 5, top: 5 }, aloud: true }
      expect(after(picked, opened, type("top", "x"), move).draft).toBeUndefined()
    })
  })
})
