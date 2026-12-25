import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Side } from "./frame.ts"
import type { Opened } from "./jobs.ts"
import { initial, reduce, unclear, type Action, type Outcome, type State } from "./state.ts"

const file = new File([], "beach.jpg")
const picture: Opened = {
  width: 400,
  height: 300,
  lossy: true,
  rich: false,
  adjusted: false,
  preview: {} as ImageBitmap,
}
const done: Outcome = {
  step: "done",
  result: {
    url: "blob:1",
    bytes: 1,
    name: "beach-cropped.jpg",
    quality: 90,
    dimmed: false,
    renewed: false,
    veiled: false,
    width: 1,
    height: 1,
  },
}

const after = (state: State, ...actions: Action[]): State => actions.reduce(reduce, state)
const opened = after(initial, { type: "picked", file }, { type: "opened", file, answer: picture })
const type = (side: Side, text: string): Action => ({ type: "typed", side, text })

describe("the state", () => {
  context("when a file can't be used", () => {
    it("lets go of it and says why, and keeps the proportions", () => {
      const state = after(
        initial,
        { type: "shaped", proportions: "1:1" },
        { type: "picked", file },
        { type: "opened", file, answer: { problem: "damaged" } },
      )
      expect(state.file).toBeUndefined()
      expect(state.refusal).toEqual({ file: "beach.jpg", problem: "damaged" })
      expect(state.proportions).toBe("1:1")
    })

    it("keeps the picture before it, with its frame and its result", () => {
      const area = { left: 1, top: 2, width: 30, height: 40 }
      const other = new File([], "forest.jpg")
      const state = after(
        opened,
        { type: "framed", area },
        { type: "went", outcome: done },
        { type: "picked", file: other },
        { type: "opened", file: other, answer: { problem: "damaged" } },
      )
      expect(state).toMatchObject({ file, picture, area, outcome: done })
      expect(state.next).toBeUndefined()
      expect(state.refusal).toEqual({ file: "forest.jpg", problem: "damaged" })
    })

    it("forgets why once another one is turned away", () => {
      const state = after(
        initial,
        { type: "picked", file },
        { type: "opened", file, answer: { problem: "damaged" } },
        { type: "rejected", file: new File([], "IMG_1.HEIC") },
      )
      expect(state).toMatchObject({ refusal: undefined, heic: true })
    })
  })

  context("when the tool's own code doesn't come for the next file", () => {
    it("can still go on with the one before", () => {
      const other = new File([], "forest.jpg")
      const stalled = after(
        opened,
        { type: "picked", file: other },
        { type: "stalled", file: other },
      )
      expect(stalled).toMatchObject({ file, next: other, stalled: true })
      const state = after(stalled, { type: "went", outcome: { step: "working" } })
      expect(state).toMatchObject({ file, next: undefined, stalled: false })
    })
  })

  context("when another file was picked while one was being opened", () => {
    it("ignores what comes in for the old one", () => {
      const other = new File([], "forest.jpg")
      const state = after(initial, { type: "picked", file }, { type: "picked", file: other })
      expect(after(state, { type: "opened", file, answer: picture })).toBe(state)
    })
  })

  context("when proportions were chosen before the next picture", () => {
    it("starts with a frame that has them", () => {
      const { area } = after(
        opened,
        { type: "shaped", proportions: "1:1" },
        { type: "picked", file },
        { type: "opened", file, answer: picture },
      )
      expect(area).toEqual({ left: 50, top: 0, width: 300, height: 300 })
    })
  })

  context("when a person types a number", () => {
    it("follows it, and doesn't hold a longer one to what its start did", () => {
      const start = after(opened, {
        type: "framed",
        area: { left: 0, top: 0, width: 400, height: 300 },
      })
      const typed = after(start, type("left", "3"), type("left", "39"), type("left", "3"))
      expect(typed.area).toEqual({ left: 3, top: 0, width: 397, height: 300 })
      expect(typed.drafts).toEqual({ left: "3" })
      expect(after(typed, { type: "left" }).drafts).toEqual({})
    })

    it("keeps what can't be used in view, and the frame as it was", () => {
      for (const text of ["", "12.5", "401", "0", "-4", "1e2"]) {
        const state = after(opened, type("width", "9"), type("width", text), { type: "left" })
        expect(unclear(state)).toEqual({ width: text })
        expect(state.area).toEqual(opened.area)
      }
    })

    it("still waits for one that can't be used when the next field is filled in", () => {
      const typed = after(opened, type("width", "401"), { type: "left" }, type("height", "50"), {
        type: "left",
      })
      expect(typed.drafts).toEqual({ width: "401" })
      expect(unclear(typed)).toEqual({ width: "401" })
      expect(typed.area).toEqual({ ...opened.area, height: 50 })

      const right = after(typed, type("width", "390"), { type: "left" })
      expect(unclear(right)).toEqual({})
      expect(right.area).toMatchObject({ width: 390, height: 50 })
    })

    it("reads the digits of other scripts", () => {
      expect(after(opened, type("width", "١٢٠")).area.width).toBe(120)
      expect(after(opened, type("width", "１２０")).area.width).toBe(120)
    })

    it("goes by the frame once that is moved", () => {
      const state = after(opened, type("width", "x"), { type: "framed", area: opened.area })
      expect(unclear(state)).toEqual({})
    })
  })

  context("when anything changes after an image was cropped", () => {
    it("takes the old result away", () => {
      const ready = after(opened, { type: "went", outcome: done })
      const changes: Action[] = [
        { type: "framed", area: opened.area },
        { type: "shaped", proportions: "3:2" },
        type("width", "20"),
        { type: "picked", file: undefined },
      ]
      for (const change of changes) expect(after(ready, change).outcome.step).toBe("ready")
      expect(after(ready, { type: "left" }).outcome).toBe(done)
    })
  })
})
